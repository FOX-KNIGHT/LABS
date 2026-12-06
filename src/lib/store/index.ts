import path from "node:path";
import { isDemo } from "@/lib/env";
import { newEventCode } from "@/lib/ids";
import { C, defaultSettings, type Settings } from "@/lib/types";
import { CountingStore } from "./count";
import { LocalStore } from "./local";
import { MemoStore } from "./memo";
import { QuotaSimStore } from "./quota-sim";
import type { Store } from "./types";

export type { Store, Tx, ListOpts } from "./types";

const g = globalThis as unknown as { __aurixStore?: Store; __aurixReady?: Promise<void> };

async function create(): Promise<Store> {
  if (isDemo) {
    const local = new LocalStore(process.env.AURIX_DATA_FILE || path.join(process.cwd(), ".data", "db.json"));
    // Development only: count the reads each page makes (see /api/dev/reads) and pretend the allowance is used up (see /api/dev/quota).
    return new MemoStore(process.env.AURIX_DEV_PAGES === "1" ? new CountingStore(new QuotaSimStore(local)) : local);
  }
  const { FirestoreStore } = await import("./firestore");
  return new MemoStore(new FirestoreStore());
}

/** Replace the store (tests only). */
export function setStore(s: Store | null): void {
  g.__aurixStore = s ?? undefined;
  g.__aurixReady = undefined;
}

/**
 * The store, ready to use. On first use it makes sure the settings document exists
 * and, in demo mode, fills an empty database with sample data.
 */
export async function db(): Promise<Store> {
  const s = (g.__aurixStore ??= await create());
  g.__aurixReady ??= (async () => {
    const existing = await s.get<Settings>(C.settings, "main");
    if (!existing) {
      if (isDemo) {
        const { seedDemo } = await import("@/lib/demo/seed");
        await seedDemo(s);
      } else {
        await s.set(C.settings, "main", { ...defaultSettings(), joinCode: newEventCode() });
      }
    }
  })().catch((e) => {
    g.__aurixReady = undefined;
    throw e;
  });
  await g.__aurixReady;
  return s;
}

/** Merge stored settings over the defaults so new fields always have a value. */
export async function getSettings(s: Store): Promise<Settings> {
  const stored = await s.get<Partial<Settings>>(C.settings, "main");
  const d = defaultSettings();
  return { ...d, ...(stored ?? {}), milestones: { ...d.milestones, ...(stored?.milestones ?? {}) } } as Settings;
}
