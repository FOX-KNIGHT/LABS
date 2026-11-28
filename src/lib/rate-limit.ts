// A small in-memory limiter. On serverless hosting each instance keeps its own counts, which is enough
// to stop accidental floods and casual guessing; it is not a hard global limit.
const g = globalThis as unknown as { __aurixRate?: Map<string, number[]> };
const hits: Map<string, number[]> = (g.__aurixRate ??= new Map());

/** Returns true when the call is allowed, false when `key` has used up `max` calls in the last `windowMs`. */
export function rateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
  }
  return true;
}
