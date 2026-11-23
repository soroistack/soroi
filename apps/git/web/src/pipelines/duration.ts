// duration shows how long something ran, like "1m 12s". A running item counts up to now.
export function duration(start: number | null, end: number | null): string {
  if (!start) return "";
  const secs = Math.max(0, (end ?? Math.floor(Date.now() / 1000)) - start);
  if (secs < 60) return `${secs}s`;
  const m = Math.floor(secs / 60);
  if (m < 60) return `${m}m ${secs % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

export function shortRef(ref: string) {
  return ref.replace(/^refs\/(heads|tags)\//, "");
}
