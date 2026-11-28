import { applicationDefault, cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore, type Query } from "firebase-admin/firestore";
import type { Eq, ListOpts, Store, Tx } from "./types";
import { mapQuota } from "./quota";
import { finishList, pushesDown } from "./util";

export function adminApp(): App {
  const existing = getApps()[0];
  if (existing) return existing;
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (projectId && clientEmail && privateKey) {
    return initializeApp({ credential: cert({ projectId, clientEmail, privateKey }), projectId });
  }
  // Google Cloud hosting (Cloud Run, App Hosting) supplies credentials automatically
  return initializeApp({ credential: applicationDefault(), projectId });
}

let fs: Firestore | null = null;
function firestore(): Firestore {
  if (!fs) {
    fs = getFirestore(adminApp());
    try {
      fs.settings({ ignoreUndefinedProperties: true });
    } catch {
      // settings can only be applied once; ignore when already applied
    }
  }
  return fs;
}

/**
 * Equality filters go to Firestore. With no filter, an order and a limit go too, so a growing log is read only as far as
 * it is shown (see pushesDown). With a filter they are applied afterwards, which keeps every query free of indexes.
 */
function listQuery(col: string, opts?: ListOpts): Query {
  let q: Query = firestore().collection(col);
  for (const [k, v] of Object.entries(opts?.where ?? {})) q = q.where(k, "==", v);
  if (pushesDown(opts)) q = q.orderBy(opts.orderBy, opts.dir === "desc" ? "desc" : "asc").limit(opts.limit);
  return q;
}

export class FirestoreStore implements Store {
  async get<T>(col: string, id: string): Promise<T | null> {
    return mapQuota(async () => {
      const s = await firestore().collection(col).doc(id).get();
      return s.exists ? (s.data() as T) : null;
    });
  }

  async list<T>(col: string, opts?: ListOpts): Promise<T[]> {
    return mapQuota(async () => {
      const snap = await listQuery(col, opts).get();
      return finishList(
        snap.docs.map((d) => d.data()),
        { orderBy: opts?.orderBy, dir: opts?.dir, limit: opts?.limit },
      ) as T[];
    });
  }

  async count(col: string, where?: Eq): Promise<number> {
    return mapQuota(async () => (await listQuery(col, where ? { where } : undefined).count().get()).data().count);
  }

  async set(col: string, id: string, data: object): Promise<void> {
    await mapQuota(() => firestore().collection(col).doc(id).set(data));
  }

  async update(col: string, id: string, patch: Record<string, unknown>): Promise<void> {
    await mapQuota(() => firestore().collection(col).doc(id).update(patch));
  }

  async delete(col: string, id: string): Promise<void> {
    await mapQuota(() => firestore().collection(col).doc(id).delete());
  }

  async transaction<R>(fn: (tx: Tx) => Promise<R>): Promise<R> {
    return mapQuota(() => this.runTransaction(fn));
  }

  private runTransaction<R>(fn: (tx: Tx) => Promise<R>): Promise<R> {
    return firestore().runTransaction(async (t) => {
      // Firestore wants every read before any write, so writes are queued and applied after the callback.
      const writes: (() => void)[] = [];
      const tx: Tx = {
        get: async <T>(col: string, id: string) => {
          const s = await t.get(firestore().collection(col).doc(id));
          return s.exists ? (s.data() as T) : null;
        },
        list: async <T>(col: string, opts?: ListOpts) => {
          const snap = await t.get(listQuery(col, opts));
          return finishList(
            snap.docs.map((d) => d.data()),
            { orderBy: opts?.orderBy, dir: opts?.dir, limit: opts?.limit },
          ) as T[];
        },
        set: (col, id, data) => {
          writes.push(() => t.set(firestore().collection(col).doc(id), data));
        },
        update: (col, id, patch) => {
          writes.push(() => t.update(firestore().collection(col).doc(id), patch));
        },
        delete: (col, id) => {
          writes.push(() => t.delete(firestore().collection(col).doc(id)));
        },
      };
      const result = await fn(tx);
      for (const w of writes) w();
      return result;
    });
  }

  async clear(cols: string[]): Promise<void> {
    return mapQuota(() => this.clearAll(cols));
  }

  private async clearAll(cols: string[]): Promise<void> {
    for (const c of cols) {
      const snap = await firestore().collection(c).get();
      for (let i = 0; i < snap.docs.length; i += 400) {
        const batch = firestore().batch();
        snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
  }
}
