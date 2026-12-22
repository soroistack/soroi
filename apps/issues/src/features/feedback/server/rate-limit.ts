// A small in-process limit for the public feedback endpoint: at most `limit` hits per key and window.
// It keeps the time each hit ends, because keys have different windows.
const hits = new Map<string, number[]>();

export function allowHit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const open = (hits.get(key) ?? []).filter((endsAt) => endsAt > now);
  if (open.length >= limit) return false;
  hits.set(key, [...open, now + windowMs]);
  if (hits.size > 10_000) {
    for (const [name, ends] of hits) {
      if (ends.every((endsAt) => endsAt <= now)) hits.delete(name);
    }
  }
  return true;
}
