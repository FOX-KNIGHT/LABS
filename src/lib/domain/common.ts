import { C, defaultSettings, type Actor, type Settings } from "@/lib/types";
import { newId, now } from "@/lib/ids";
import type { Store, Tx } from "@/lib/store";

export async function settingsTx(tx: Tx): Promise<Settings> {
  const stored = await tx.get<Partial<Settings>>(C.settings, "main");
  const d = defaultSettings();
  return { ...d, ...(stored ?? {}), milestones: { ...d.milestones, ...(stored?.milestones ?? {}) } } as Settings;
}

function entry(actor: Actor, action: string, summary: string, target: string) {
  return { id: newId("a"), at: now(), actor: actor.email, actorName: actor.name, actorRole: actor.role, action, summary, target };
}

/** Write an activity-log entry as part of a transaction. */
export function logTx(tx: Tx, actor: Actor, action: string, summary: string, target = ""): void {
  const e = entry(actor, action, summary, target);
  tx.set(C.activity, e.id, e);
}

export async function logNow(s: Store, actor: Actor, action: string, summary: string, target = ""): Promise<void> {
  const e = entry(actor, action, summary, target);
  await s.set(C.activity, e.id, e);
}

export const cleanName = (v: string, max = 40): string => v.trim().replace(/\s+/g, " ").slice(0, max);
export const cleanText = (v: string, max: number): string => v.trim().slice(0, max);
export const isEmail = (v: string): boolean => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v);
