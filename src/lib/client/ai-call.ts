// Calling the AI routes from the browser. When the scanner is only busy for a moment, it waits a few seconds and asks again by
// itself (a "busy" answer never costs a scan). Free of React, so the rules can be tested.

export interface AiReplyBody {
  ok?: boolean;
  error?: string;
  kind?: string;
  retryAfter?: number | null;
  daily?: boolean;
  left?: number | null;
}

export type AiCall<T> =
  | { ok: true; data: T; left: number | null | undefined }
  | { ok: false; message: string; kind: string; left: number | null | undefined }
  | { aborted: true };

/** How many times to ask again after "busy". */
export const MAX_RETRIES = 2;
/** The longest a person is asked to wait by themselves. */
export const LONGEST_WAIT_S = 20;

/** Seconds to wait before asking again, or null when asking again would not help. */
export function retryDelay(r: Pick<AiReplyBody, "kind" | "retryAfter" | "daily">, random: () => number = Math.random): number | null {
  const jitter = random() * 3; // so a room of phones does not ask in the same second
  if (r.kind === "busy") return Math.min(r.retryAfter ?? 6, LONGEST_WAIT_S) + jitter;
  if (r.kind === "quota" && !r.daily && typeof r.retryAfter === "number" && r.retryAfter <= LONGEST_WAIT_S) return r.retryAfter + jitter;
  return null;
}

function sleepFor(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const t = setTimeout(done, ms);
    function done() {
      clearTimeout(t);
      signal?.removeEventListener("abort", done);
      resolve();
    }
    signal?.addEventListener("abort", done, { once: true });
  });
}

export interface CallOptions<T> {
  /** takes the answer out of the reply, or undefined when the reply has none */
  pick: (body: Record<string, unknown>) => T | undefined;
  fallback: string;
  signal?: AbortSignal;
  /** called before each wait, with the seconds */
  onWait?: (seconds: number) => void;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  random?: () => number;
}

export async function callAi<T>(url: string, payload: unknown, o: CallOptions<T>): Promise<AiCall<T>> {
  const send = o.fetchImpl ?? fetch;
  const sleep = o.sleep ?? sleepFor;
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await send(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload), signal: o.signal });
    } catch {
      if (o.signal?.aborted) return { aborted: true };
      return { ok: false, kind: "network", message: "No connection. Check your internet and try again.", left: undefined };
    }
    const body = (await res.json().catch(() => null)) as (AiReplyBody & Record<string, unknown>) | null;
    if (o.signal?.aborted) return { aborted: true };
    if (res.ok && body?.ok) {
      const data = o.pick(body);
      if (data !== undefined) return { ok: true, data, left: body.left };
    }
    const wait = attempt < MAX_RETRIES ? retryDelay(body ?? {}, o.random) : null;
    if (wait !== null) {
      o.onWait?.(Math.ceil(wait));
      await sleep(wait * 1000, o.signal);
      if (o.signal?.aborted) return { aborted: true };
      continue;
    }
    return { ok: false, kind: body?.kind ?? "error", message: body?.error || o.fallback, left: body?.left };
  }
}

/** "3 scans left today", or null when there is no limit. */
export function leftText(left: number | null | undefined): string | null {
  if (left === null || left === undefined) return null;
  return `${left} ${left === 1 ? "scan" : "scans"} left today`;
}
