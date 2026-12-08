// The response time chart: 24 hours in 15-minute slots, oldest first.
export const SLOT_MINUTES = 15;
export const SLOTS = (24 * 60) / SLOT_MINUTES;

export type SeriesSlot = {
  start: Date;
  // Average answer time of the checks that did not fail. Null: no answer in this slot.
  ms: number | null;
  failed: number;
};

export function slotStart(date: Date) {
  const size = SLOT_MINUTES * 60_000;
  return new Date(Math.floor(date.getTime() / size) * size);
}

export function buildSeries(
  rows: { bucket: Date; ms: number | null; failed: number }[],
  now: Date,
): SeriesSlot[] {
  const last = slotStart(now).getTime();
  const size = SLOT_MINUTES * 60_000;
  const byStart = new Map(rows.map((row) => [row.bucket.getTime(), row]));
  return Array.from({ length: SLOTS }, (_, index) => {
    const start = last - (SLOTS - 1 - index) * size;
    const row = byStart.get(start);
    return {
      start: new Date(start),
      ms: row?.ms ?? null,
      failed: row?.failed ?? 0,
    };
  });
}
