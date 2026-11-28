// Shared helpers for server actions. This file is NOT a "use server" file: those may only export async actions.
import { revalidatePath } from "next/cache";
import { loadIdentity, type Session } from "@/lib/auth/session";
import { bumpWithin, teamOf, type PulseChange } from "@/lib/domain/pulse";
import type { Person } from "@/lib/domain/teams";
import { db } from "@/lib/store";
import { guard, Rejected, type ActionResult } from "@/lib/result";

/**
 * Tell open pages that something changed, so they can refresh themselves. It waits for the note to be written (a moment) so the
 * page drawn right after this change already knows about it, but never longer than a second and a half, and a problem here never
 * turns a saved change into an error.
 */
export async function announce(change: PulseChange): Promise<void> {
  try {
    await bumpWithin(await db(), change);
  } catch (e) {
    console.warn("pulse: could not record a change", e instanceof Error ? e.message : e);
  }
}

export { teamOf };

/**
 * Run an action body, turn thrown Rejected errors into a result, and refresh every page after a success.
 * `change` says which open pages should refresh themselves because of it.
 */
export async function run<T = unknown>(fn: () => Promise<ActionResult<T>>, change?: PulseChange | ((r: ActionResult<T>) => PulseChange)): Promise<ActionResult<T>> {
  const r = await guard(fn);
  if (r.ok) {
    revalidatePath("/", "layout");
    if (change) await announce(typeof change === "function" ? change(r) : change);
  }
  return r;
}

/** A text field, trimmed and cut to a length. Missing fields become an empty string. */
export function str(fd: FormData, key: string, max = 500): string {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

/** A checkbox: browsers send nothing when it is unticked. */
export function flag(fd: FormData, key: string): boolean {
  const v = fd.get(key);
  return v === "on" || v === "true" || v === "1";
}

/** A whole number, or null when the field is empty or not a number. */
export function int(fd: FormData, key: string): number | null {
  const v = str(fd, key, 12);
  if (!v) return null;
  const n = Number(v);
  return Number.isInteger(n) ? n : null;
}

/** A number that may have a decimal part (marks). Empty means "not marked". */
export function num(fd: FormData, key: string): number | null {
  const v = str(fd, key, 12);
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export const personOf = (s: Session): Person => ({ email: s.email, name: s.name, photo: s.picture });

export type Joiner = Person & { registered: boolean };

/** Who may join a team or redeem a code: a signed-in person who is not yet in a team. "registered" means they are already in the event (roster or event code). */
export async function joiner(): Promise<Joiner> {
  const id = await loadIdentity();
  if (id.kind === "unregistered") return { ...personOf(id.session), registered: false };
  if (id.kind === "member" && !id.member.teamId) return { email: id.member.email, name: id.member.name, photo: id.member.photo, registered: true };
  if (id.kind === "member") throw new Rejected("You are already in a team.");
  if (id.kind === "host") throw new Rejected("Host accounts do not join teams.");
  throw new Rejected("Please sign in first.");
}
