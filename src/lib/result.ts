import { quotaMessage } from "@/lib/quota-time";
import { isQuotaError } from "@/lib/store/quota";

export type ActionResult<T = undefined> = { ok: true; message?: string; data?: T } | { ok: false; error: string };

/** What a form shows after it was submitted: nothing yet, or the result of the last try. */
export type FormState = ActionResult<unknown> | null;

export function ok<T = undefined>(message?: string, data?: T): ActionResult<T> {
  return { ok: true, message, data };
}

export function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

/** Thrown inside domain code to stop with a message the person can read. Everything else becomes a generic error. */
export class Rejected extends Error {
  constructor(message: string) {
    super(message);
    this.name = "Rejected";
  }
}

export function toFail(e: unknown): { ok: false; error: string } {
  if (e instanceof Rejected) return fail(e.message);
  if (isQuotaError(e)) return fail(quotaMessage());
  console.error(e);
  return fail("Something went wrong. Please try again.");
}

/** Run domain code and turn thrown Rejected errors into a failed result. */
export async function guard<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await fn();
  } catch (e) {
    return toFail(e);
  }
}
