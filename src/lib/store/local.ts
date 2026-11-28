import fs from "node:fs";
import path from "node:path";
import type { Eq, ListOpts, Store, Tx } from "./types";
import { MAX_TX_WRITES, StrictStoreError, checkId, checkSet, checkSize, checkUpdate, checkWhere, matchesWhere, stripUndefined, strictStore } from "./strict";
import { finishList, pushesDown } from "./util";

type DB = Record<string, Record<string, unknown>>;

/**
 * A tiny JSON-file database for demo mode and tests. One process, one writer.
 * Every write goes through a queue, so transactions behave like Firestore ones.
 * With AURIX_STRICT_STORE=1 (the test suite sets it) it also refuses what Firestore refuses and runs every transaction
 * twice, the way Firestore does when another change gets in the way. See strict.ts.
 */
export class LocalStore implements Store {
  private db: DB = {};
  private chain: Promise<unknown> = Promise.resolve();
  private strict = strictStore();

  constructor(private file: string | null) {
    if (file) {
      try {
        this.db = JSON.parse(fs.readFileSync(file, "utf8")) as DB;
      } catch {
        this.db = {};
      }
    }
  }

  private save(): void {
    if (!this.file) return;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file + ".tmp", JSON.stringify(this.db));
      fs.renameSync(this.file + ".tmp", this.file);
    } catch {
      // read-only file system: keep running from memory
    }
  }

  private serial<T>(fn: () => T | Promise<T>): Promise<T> {
    const run = async () => fn();
    const p = this.chain.then(run, run) as Promise<T>;
    this.chain = p.then(
      () => undefined,
      () => undefined,
    );
    return p;
  }

  private vetId(col: string, id: string): void {
    if (this.strict) checkId(col, id);
  }

  /** What Firestore would store for this document (undefined fields left out), or an error when it would refuse it. */
  private vetSet(col: string, id: string, data: object): object {
    if (!this.strict) return data;
    checkSet(col, id, data);
    const clean = stripUndefined(data);
    checkSize(col, id, clean);
    return clean;
  }

  private vetUpdate(col: string, id: string, patch: Record<string, unknown>): void {
    if (this.strict) checkUpdate(col, id, patch);
  }

  private rawGet<T>(col: string, id: string): T | null {
    this.vetId(col, id);
    const v = this.db[col]?.[id];
    return v === undefined ? null : (structuredClone(v) as T);
  }

  private rawList<T>(col: string, opts?: ListOpts): T[] {
    let rows = Object.values(this.db[col] ?? {}).map((v) => structuredClone(v) as object);
    if (!this.strict) return finishList(rows, opts) as T[];
    // Firestore matches a filter only on a field that exists (null included), and leaves out a document
    // that lacks the field it is asked to order by when it does the ordering itself.
    const where = opts?.where ?? {};
    checkWhere(col, where);
    rows = rows.filter((r) => matchesWhere(r, where));
    if (pushesDown(opts)) rows = rows.filter((r) => (r as Record<string, unknown>)[opts.orderBy] !== undefined);
    return finishList(rows, { orderBy: opts?.orderBy, dir: opts?.dir, limit: opts?.limit }) as T[];
  }

  private rawSet(col: string, id: string, data: object): void {
    (this.db[col] ??= {})[id] = structuredClone(data);
  }

  private rawUpdate(col: string, id: string, patch: Record<string, unknown>): void {
    const cur = this.db[col]?.[id];
    if (cur === undefined) throw new Error(`No document ${col}/${id} to update`);
    const merged = { ...(cur as object), ...structuredClone(patch) };
    if (this.strict) checkSize(col, id, merged);
    (this.db[col] as Record<string, unknown>)[id] = merged;
  }

  private rawDelete(col: string, id: string): void {
    this.vetId(col, id);
    if (this.db[col]) delete this.db[col][id];
  }

  get<T>(col: string, id: string): Promise<T | null> {
    return this.serial(() => this.rawGet<T>(col, id));
  }

  list<T>(col: string, opts?: ListOpts): Promise<T[]> {
    return this.serial(() => this.rawList<T>(col, opts));
  }

  count(col: string, where?: Eq): Promise<number> {
    return this.serial(() => this.rawList<object>(col, where ? { where } : undefined).length);
  }

  set(col: string, id: string, data: object): Promise<void> {
    return this.serial(() => {
      this.rawSet(col, id, this.vetSet(col, id, data));
      this.save();
    });
  }

  update(col: string, id: string, patch: Record<string, unknown>): Promise<void> {
    return this.serial(() => {
      this.vetUpdate(col, id, patch);
      this.rawUpdate(col, id, patch);
      this.save();
    });
  }

  delete(col: string, id: string): Promise<void> {
    return this.serial(() => {
      this.rawDelete(col, id);
      this.save();
    });
  }

  /** A transaction's view of the store: reads see what is committed, writes wait in `ops` until the callback returns. */
  private txOver(ops: (() => void)[]): Tx {
    return {
      get: async <T>(col: string, id: string) => this.rawGet<T>(col, id),
      list: async <T>(col: string, opts?: ListOpts) => this.rawList<T>(col, opts),
      set: (col, id, data) => {
        const copy = structuredClone(this.vetSet(col, id, data));
        ops.push(() => this.rawSet(col, id, copy));
      },
      update: (col, id, patch) => {
        this.vetUpdate(col, id, patch);
        const copy = structuredClone(patch);
        ops.push(() => this.rawUpdate(col, id, copy));
      },
      delete: (col, id) => {
        ops.push(() => this.rawDelete(col, id));
      },
    };
  }

  transaction<R>(fn: (tx: Tx) => Promise<R>): Promise<R> {
    return this.serial(async () => {
      // Under test, the callback runs once and is thrown away first. A callback that does anything besides reading and
      // queueing writes (counting, sending, changing something outside) then shows up as a doubled effect, which is what Firestore's retry would do.
      if (this.strict) await fn(this.txOver([]));
      const ops: (() => void)[] = [];
      const result = await fn(this.txOver(ops));
      if (this.strict && ops.length > MAX_TX_WRITES) throw new StrictStoreError(`one transaction has ${ops.length} writes; keep it to ${MAX_TX_WRITES}`);
      for (const op of ops) op();
      this.save();
      return result;
    });
  }

  clear(cols: string[]): Promise<void> {
    return this.serial(() => {
      for (const c of cols) delete this.db[c];
      this.save();
    });
  }
}
