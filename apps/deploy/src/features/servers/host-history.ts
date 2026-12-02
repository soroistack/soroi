export interface DiskReading {
  t: number;
  usedBytes: number;
  totalBytes: number;
  freeBytes: number | null;
}

export interface MemoryReading {
  t: number;
  usedBytes: number;
  totalBytes: number;
}

// The disk and memory of an app server over a window, from the agent's reports.
export interface HostHistory {
  disk: DiskReading[];
  memory: MemoryReading[];
}

// The chart's top is the usable space, as `df` counts it: the root-only reserve counts as full.
export function diskChartOf(readings: readonly DiskReading[]) {
  const last = readings.at(-1);
  return {
    points: readings.map((reading) => ({ t: reading.t, v: reading.usedBytes })),
    capacityBytes: last
      ? last.freeBytes === null
        ? last.totalBytes
        : last.usedBytes + last.freeBytes
      : null,
  };
}

export function memoryChartOf(readings: readonly MemoryReading[]) {
  return {
    points: readings.map((reading) => ({ t: reading.t, v: reading.usedBytes })),
    capacityBytes: readings.at(-1)?.totalBytes ?? null,
  };
}

// Live readings come every 10 seconds. An open page keeps one per minute and always the newest.
export const LIVE_READING_GAP_MS = 60_000;

// Adds a live reading when it is newer than the last one, and drops readings older than the window.
export function appendReading<Reading extends { t: number }>(
  readings: readonly Reading[],
  live: Reading | null,
  windowMs: number,
): Reading[] {
  if (!live || live.t <= (readings.at(-1)?.t ?? 0)) return [...readings];
  const kept = readings.filter((reading) => reading.t > live.t - windowMs);
  const previous = kept.at(-1);
  const beforePrevious = kept.at(-2);
  if (
    previous &&
    beforePrevious &&
    previous.t - beforePrevious.t < LIVE_READING_GAP_MS
  ) {
    kept.pop();
  }
  return [...kept, live];
}

export function appendHostReadings(
  history: HostHistory,
  live: { disk: DiskReading | null; memory: MemoryReading | null },
  windowMs: number,
): HostHistory {
  return {
    disk: appendReading(history.disk, live.disk, windowMs),
    memory: appendReading(history.memory, live.memory, windowMs),
  };
}
