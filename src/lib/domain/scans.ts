import { C, type ScanUsage } from "@/lib/types";
import type { Store } from "@/lib/store";

// A participant's daily allowance of photo scans. It protects the AI service's own daily limit, which is shared by everyone.

/** The time zone whose midnight starts a new day for the allowance. India unless the event says otherwise. */
export function eventTimeZone(): string {
  const tz = process.env.NEXT_PUBLIC_EVENT_TZ?.trim();
  if (!tz) return "Asia/Kolkata";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return "Asia/Kolkata";
  }
}

/** The local calendar date, like "2026-11-24". */
export function scanDay(now: Date = new Date(), timeZone: string = eventTimeZone()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

const idOf = (email: string, day: string) => `${email}__${day}`;

export type Reservation =
  | { ok: true; day: string; used: number; /** null when there is no limit */ left: number | null }
  | { ok: false; day: string; used: number; left: 0 };

/** Take one scan from today's allowance. `limit` 0 means no limit: nothing is stored. Safe when several scans arrive together. */
export async function reserveScan(s: Store, email: string, limit: number, now: Date = new Date()): Promise<Reservation> {
  const day = scanDay(now);
  if (limit <= 0) return { ok: true, day, used: 0, left: null };
  return s.transaction(async (tx) => {
    const cur = await tx.get<ScanUsage>(C.scanUsage, idOf(email, day));
    const used = cur?.used ?? 0;
    if (used >= limit) return { ok: false as const, day, used, left: 0 as const };
    const next: ScanUsage = { id: idOf(email, day), email, day, used: used + 1, updatedAt: now.toISOString() };
    tx.set(C.scanUsage, next.id, next);
    return { ok: true as const, day, used: next.used, left: limit - next.used };
  });
}

/** Give a scan back when the AI service failed through no fault of the participant. Never goes below zero. Best effort. */
export async function refundScan(s: Store, email: string, day: string, now: Date = new Date()): Promise<void> {
  try {
    await s.transaction(async (tx) => {
      const cur = await tx.get<ScanUsage>(C.scanUsage, idOf(email, day));
      if (cur && cur.used > 0) tx.update(C.scanUsage, cur.id, { used: cur.used - 1, updatedAt: now.toISOString() });
    });
  } catch (e) {
    console.warn("scans: could not give a scan back", e instanceof Error ? e.message : e);
  }
}

/** Scans left today, or null when there is no limit. */
export async function scansLeft(s: Store, email: string, limit: number, now: Date = new Date()): Promise<number | null> {
  if (limit <= 0) return null;
  const cur = await s.get<ScanUsage>(C.scanUsage, idOf(email, scanDay(now)));
  return Math.max(limit - (cur?.used ?? 0), 0);
}

/** When the allowance comes back: the next local midnight, for the message "back at midnight". */
export function midnightNote(): string {
  return "Your scans come back at midnight.";
}
