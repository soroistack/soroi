// "1:05:09" for a running timer.
export function formatClock(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

// "1:05" hours and minutes, for entries and totals.
export function formatHours(ms: number) {
  const minutes = Math.max(0, Math.round(ms / 60_000));
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

// "1.08" decimal hours, for invoices.
export function decimalHours(ms: number) {
  return (Math.max(0, ms) / 3600_000).toFixed(2);
}

export function entryLength(
  entry: { startedAt: Date; endedAt: Date | null },
  now: number,
) {
  return (entry.endedAt?.getTime() ?? now) - entry.startedAt.getTime();
}
