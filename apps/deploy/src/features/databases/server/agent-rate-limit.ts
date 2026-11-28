// A fixed-window request counter per key, in memory. One Dokkr process serves the agent API,
// so a shared store is not needed; a restart resets the counts, which only loosens the limit.
export function createRateLimiter(options: {
  limit: number;
  windowMs: number;
  now?: () => number;
}) {
  const now = options.now ?? Date.now;
  const windows = new Map<string, { start: number; count: number }>();

  return function take(key: string) {
    const time = now();
    if (windows.size > 10_000) {
      for (const [entry, window] of windows) {
        if (time - window.start >= options.windowMs) windows.delete(entry);
      }
    }
    const current = windows.get(key);
    if (!current || time - current.start >= options.windowMs) {
      windows.set(key, { start: time, count: 1 });
      return true;
    }
    current.count += 1;
    return current.count <= options.limit;
  };
}
