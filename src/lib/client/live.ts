// The rules for the "update by itself" check, kept free of the browser so they can be tested.

export interface PulseReply {
  ok: boolean;
  on?: boolean;
  v?: Record<string, number>;
  t?: Record<string, number>;
}

/** Ask the server at most this often while a page is open and in view. */
export const POLL_MS = 90_000;
/** Stop asking after this long without a tap, key press or scroll. */
export const IDLE_MS = 10 * 60_000;
/** When someone comes back to the tab, check at once if the last check was longer ago than this. */
export const RESUME_AFTER_MS = 30_000;
const SLOWEST_MS = 5 * 60_000;

/** The numbers a page cares about: "ann", "doubts", "subs", "att", or "t:<team id>". */
export function watched(reply: Pick<PulseReply, "v" | "t">, watch: readonly string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of watch) out[k] = (k.startsWith("t:") ? reply.t?.[k.slice(2)] : reply.v?.[k]) ?? 0;
  return out;
}

/**
 * True when any watched number is higher than the page has seen. Only a higher number counts: an older answer that a cache
 * still holds is never a reason to redraw the page.
 */
export function hasRisen(before: Record<string, number>, after: Record<string, number>): boolean {
  return Object.keys(after).some((k) => after[k] > (before[k] ?? 0));
}

/** What a page has seen once it learns of newer numbers: the higher of each. */
export function mergeSeen(before: Record<string, number>, learned: Record<string, number>): Record<string, number> {
  const out = { ...before };
  for (const k of Object.keys(learned)) out[k] = Math.max(out[k] ?? 0, learned[k]);
  return out;
}

/** Time to the next check: the usual gap, doubled after each failure up to five minutes, spread a little so phones do not all ask together. */
export function nextDelay(failures: number, random: () => number = Math.random): number {
  const base = Math.min(POLL_MS * 2 ** Math.max(0, failures), SLOWEST_MS);
  return Math.round(base * (0.8 + random() * 0.4));
}

/** A page should not redraw under someone who is writing: it waits until the box is empty or they leave it. */
export function isWriting(el: Element | null): boolean {
  if (!el) return false;
  if (el.tagName === "TEXTAREA") return (el as HTMLTextAreaElement).value.trim() !== "";
  if (el.tagName === "INPUT") {
    const t = (el as HTMLInputElement).type;
    return ["text", "search", "email", "url", "tel", "number", "password"].includes(t) && (el as HTMLInputElement).value.trim() !== "";
  }
  return (el as HTMLElement).isContentEditable === true;
}
