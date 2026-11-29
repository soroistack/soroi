// Fixed-window counters in memory. Enough while Deploy runs as one process.
export function createRateLimit(args: { max: number; windowMs: number }) {
  const windows = new Map<string, { start: number; count: number }>();
  return function take(key: string, now = Date.now()) {
    const current = windows.get(key);
    if (!current || now - current.start >= args.windowMs) {
      // Drop finished windows now and then, so the map stays small.
      if (windows.size > 10_000) {
        for (const [entry, value] of windows) {
          if (now - value.start >= args.windowMs) windows.delete(entry);
        }
      }
      windows.set(key, { start: now, count: 1 });
      return true;
    }
    if (current.count >= args.max) return false;
    current.count += 1;
    return true;
  };
}
