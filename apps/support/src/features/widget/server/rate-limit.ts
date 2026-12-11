// A small in-process limit for the public widget API: at most `limit` hits per key and window.
const store = globalThis as { supportRateLimits?: Map<string, number[]> };
const hits = (store.supportRateLimits ??= new Map<string, number[]>());

export function allowHit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((at) => now - at < windowMs);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 10_000) {
    for (const [name, times] of hits) {
      if (times.every((at) => now - at >= windowMs)) hits.delete(name);
    }
  }
  return true;
}
