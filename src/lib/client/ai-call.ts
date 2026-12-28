// Calling the AI routes from the browser. Free of React so the rules can be tested.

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

export interface CallOptions<T> {
  pick: (body: Record<string, unknown>) => T | undefined;
  fallback: string;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}

export async function callAi<T>(url: string, payload: unknown, o: CallOptions<T>): Promise<AiCall<T>> {
  const send = o.fetchImpl ?? fetch;
  let res: Response;
  try {
    res = await send(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: o.signal,
    });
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
  return { ok: false, kind: body?.kind ?? "error", message: body?.error || o.fallback, left: body?.left };
}
