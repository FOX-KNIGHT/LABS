import { C, type Pulse } from "@/lib/types";
import type { ActionResult } from "@/lib/result";
import { getSettings, type Store } from "@/lib/store";

export type PulseKey = "ann" | "doubts" | "subs" | "att";
export interface PulseChange {
  keys?: PulseKey[];
  /** teams that should refresh: ids of the teams the change is about */
  teams?: string[];
}

export const emptyPulse = (): Pulse => ({ ann: 0, doubts: 0, subs: 0, att: 0, team: {} });

/**
 * The counters after a change. Each one holds the time (in milliseconds) of the last change, and always goes up by at least one,
 * so a page only has to ask "is it higher than what I saw?". Because it follows the clock, it also stays correct if the
 * document is ever cleared. Pure, so it is easy to test.
 */
export function applyPulse(cur: Partial<Pulse> | null, change: PulseChange, nowMs: number = Date.now()): Pulse {
  const next: Pulse = { ...emptyPulse(), ...(cur ?? {}), team: { ...(cur?.team ?? {}) } };
  const up = (n: number | undefined) => Math.max((n ?? 0) + 1, nowMs);
  for (const k of change.keys ?? []) next[k] = up(next[k]);
  for (const t of change.teams ?? []) next.team[t] = up(next.team[t]);
  return next;
}

/** Tells open pages that something changed. A failure is logged and swallowed: the change itself has already been saved. */
export async function bumpPulse(s: Store, change: PulseChange): Promise<void> {
  try {
    await s.transaction(async (tx) => {
      tx.set(C.meta, "pulse", applyPulse(await tx.get<Pulse>(C.meta, "pulse"), change));
    });
  } catch (e) {
    console.warn("pulse: could not record a change", e instanceof Error ? e.message : e);
  }
  forgetPulseSnapshot(); // the next answer from this server must include the change
}

/** Record a change and wait for it, but never longer than `waitMs`: a slow or hung database must not hold up an action that already succeeded. */
export async function bumpWithin(s: Store, change: PulseChange, waitMs = 1500): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([bumpPulse(s, change), new Promise<void>((resolve) => (timer = setTimeout(resolve, waitMs)))]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** The team a finished action was about, when its data says so. */
export function teamOf(r: ActionResult<unknown>): string[] {
  const d = r.ok ? (r.data as { teamId?: unknown } | undefined) : undefined;
  return typeof d?.teamId === "string" ? [d.teamId] : [];
}

export async function readPulse(s: Store): Promise<Pulse> {
  return applyPulse(await s.get<Pulse>(C.meta, "pulse"), {});
}

/** What the check endpoint answers, and what a page is given when it is drawn. */
export interface PulseSnapshot {
  /** false when a lead has turned live updates off */
  on: boolean;
  v: Record<PulseKey, number>;
  t: Record<string, number>;
}

// Every open page asks, so one instance answers from memory for a few seconds instead of reading the database each time.
// (AURIX_PULSE_TTL_MS exists for testing only: 0 means "always read".)
const ttlFromEnv = Number(process.env.AURIX_PULSE_TTL_MS);
export const SNAPSHOT_TTL_MS = Number.isFinite(ttlFromEnv) && process.env.AURIX_PULSE_TTL_MS !== undefined && process.env.AURIX_PULSE_TTL_MS !== "" ? Math.min(Math.max(ttlFromEnv, 0), 60_000) : 15_000;
let held: { store: Store; at: number; value: PulseSnapshot } | null = null;

export async function pulseSnapshot(s: Store, nowMs: number = Date.now()): Promise<PulseSnapshot> {
  if (held && held.store === s && nowMs - held.at < SNAPSHOT_TTL_MS) return held.value;
  const [pulse, settings] = await Promise.all([readPulse(s), getSettings(s)]);
  const value: PulseSnapshot = { on: settings.liveRefresh, v: { ann: pulse.ann, doubts: pulse.doubts, subs: pulse.subs, att: pulse.att }, t: pulse.team };
  held = { store: s, at: nowMs, value };
  return value;
}

export function forgetPulseSnapshot(): void {
  held = null;
}
