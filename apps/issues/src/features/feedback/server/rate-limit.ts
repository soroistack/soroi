// A small in-process limit for the public feedback endpoint: at most `limit` hits per key and window.
const hits = new Map<string, number[]>();

export function allowHit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((at) => now - at < windowMs);
  if (recent.length >= limit) return false;
  hits.set(key, [...recent, now]);
  if (hits.size > 10_000) {
    for (const [name, times] of hits) {
      if (times.every((at) => now - at >= windowMs)) hits.delete(name);
    }
  }
  return true;
}
