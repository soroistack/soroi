import { describe, expect, it } from "vitest";
import {
  appendReading,
  diskChartOf,
  memoryChartOf,
  LIVE_READING_GAP_MS,
} from "~/features/servers/host-history";

const reading = (t: number, usedBytes = 10, freeBytes: number | null = 30) => ({
  t,
  usedBytes,
  totalBytes: 50,
  freeBytes,
});

describe("diskChartOf", () => {
  it("charts used bytes up to the usable space of the last reading", () => {
    expect(diskChartOf([reading(1, 10), reading(2, 20)])).toEqual({
      points: [
        { t: 1, v: 10 },
        { t: 2, v: 20 },
      ],
      capacityBytes: 50,
    });
    expect(diskChartOf([reading(1, 10, null)]).capacityBytes).toBe(50);
    expect(diskChartOf([reading(1, 45, 0)]).capacityBytes).toBe(45);
    expect(diskChartOf([])).toEqual({ points: [], capacityBytes: null });
  });
});

describe("memoryChartOf", () => {
  it("charts used bytes up to the total memory of the last reading", () => {
    expect(
      memoryChartOf([
        { t: 1, usedBytes: 10, totalBytes: 40 },
        { t: 2, usedBytes: 20, totalBytes: 80 },
      ]),
    ).toEqual({
      points: [
        { t: 1, v: 10 },
        { t: 2, v: 20 },
      ],
      capacityBytes: 80,
    });
    expect(memoryChartOf([])).toEqual({ points: [], capacityBytes: null });
  });
});

describe("appendReading", () => {
  const minutes = (count: number) => count * 60_000;

  it("adds newer readings and ignores old or missing ones", () => {
    const samples = [reading(minutes(0)), reading(minutes(5))];
    expect(appendReading(samples, null, minutes(60))).toEqual(samples);
    expect(appendReading(samples, reading(minutes(5)), minutes(60))).toEqual(
      samples,
    );
    expect(
      appendReading(samples, reading(minutes(6)), minutes(60)).map(
        (entry) => entry.t,
      ),
    ).toEqual([minutes(0), minutes(5), minutes(6)]);
  });

  it("keeps one live reading per minute and always the newest", () => {
    let readings = [reading(0), reading(minutes(5))];
    for (let t = minutes(5) + 10_000; t <= minutes(7); t += 10_000) {
      readings = appendReading(readings, reading(t), minutes(60));
    }
    const times = readings.map((entry) => entry.t);
    expect(times.at(-1)).toBe(minutes(7));
    for (const [index, t] of times.slice(1, -1).entries()) {
      expect(t - (times[index] ?? 0)).toBeGreaterThanOrEqual(
        LIVE_READING_GAP_MS,
      );
    }
  });

  it("drops readings older than the window", () => {
    const readings = [reading(0), reading(minutes(30))];
    expect(
      appendReading(readings, reading(minutes(61)), minutes(60)).map(
        (entry) => entry.t,
      ),
    ).toEqual([minutes(30), minutes(61)]);
  });
});
