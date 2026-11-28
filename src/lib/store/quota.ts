// The free database has a daily allowance. When it is used up, Firestore answers "resource exhausted" (gRPC code 8).
// This file turns that into one clear error the rest of the app can recognise, so people see a calm message instead of a crash.

export class QuotaError extends Error {
  constructor(message = "The database has reached its daily limit.") {
    super(message);
    this.name = "QuotaError";
  }
}

/** True for our own QuotaError and for what Firestore, gRPC and the REST API say when an allowance or a rate is used up. */
export function isQuotaError(e: unknown): boolean {
  if (e instanceof QuotaError) return true;
  if (!e || typeof e !== "object") return false;
  const x = e as { code?: unknown; status?: unknown; message?: unknown; name?: unknown };
  if (x.name === "QuotaError") return true;
  const text = typeof x.message === "string" ? x.message : "";
  return x.code === 8 || x.code === "resource-exhausted" || x.code === "RESOURCE_EXHAUSTED" || x.status === "RESOURCE_EXHAUSTED" || /RESOURCE_EXHAUSTED|Quota exceeded/i.test(text);
}

/** Run a database call and report a used-up allowance as a QuotaError. Every other error passes through untouched. */
export async function mapQuota<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof QuotaError) throw e;
    throw isQuotaError(e) ? new QuotaError() : e;
  }
}
