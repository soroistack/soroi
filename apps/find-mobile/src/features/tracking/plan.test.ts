import { describe, expect, it } from "vitest";
import {
  fenceRadius,
  isFixRequest,
  MAX_FENCE_M,
  MIN_FENCE_M,
  mergeQueue,
  worthSending,
} from "~/features/tracking/plan";

// About 111 m per 0.001° of latitude.
const fix = (lat: number, time: number, accuracy = 20) => ({
  lng: 24.75,
  lat,
  accuracy,
  time,
});

describe("fenceRadius", () => {
  it("grows with speed and stays within bounds", () => {
    const start = fix(59.4, 0);
    // 550 m in 10 minutes: walking pace.
    expect(fenceRadius(start, fix(59.405, 600_000))).toBe(MIN_FENCE_M);
    // 11 km in 10 minutes: a car on a main road.
    const car = fenceRadius(start, fix(59.5, 600_000));
    expect(car).toBeGreaterThan(1500);
    expect(car).toBeLessThanOrEqual(MAX_FENCE_M);
  });

  it("trusts the motion sensor over the speed", () => {
    expect(fenceRadius(null, fix(59.4, 0), "automotive")).toBe(1500);
    expect(fenceRadius(null, fix(59.4, 0), "walking")).toBe(MIN_FENCE_M);
  });

  it("keeps a rough fix from tripping its own fence", () => {
    expect(fenceRadius(null, fix(59.4, 0, 400))).toBe(600);
  });
});

describe("worthSending", () => {
  it("skips moves inside the fix error, sends real moves and a heartbeat", () => {
    const last = fix(59.4, 0);
    expect(worthSending(null, last)).toBe(true);
    expect(worthSending(last, fix(59.4003, 60_000))).toBe(false);
    expect(worthSending(last, fix(59.402, 60_000))).toBe(true);
    expect(worthSending(last, fix(59.4, 31 * 60_000))).toBe(true);
    expect(worthSending(last, fix(59.402, 60_000, 500))).toBe(false);
  });
});

describe("mergeQueue", () => {
  it("sorts, drops repeats and keeps the newest 100", () => {
    const old = Array.from({ length: 99 }, (_, i) => fix(59.4, i));
    const merged = mergeQueue(old, [
      fix(59.4, 5),
      fix(59.5, 200),
      fix(59.6, 100),
    ]);
    expect(merged).toHaveLength(100);
    expect(merged[0]!.time).toBe(1);
    expect(merged.at(-1)!.time).toBe(200);
  });
});

describe("isFixRequest", () => {
  it("reads the Android and iOS payloads", () => {
    expect(isFixRequest({ data: { dataString: '{"type":"fix"}' } })).toBe(true);
    expect(isFixRequest({ data: { body: '{"type":"fix"}' } })).toBe(true);
    expect(isFixRequest({ data: { body: { type: "fix" } } })).toBe(true);
    expect(isFixRequest({ data: { dataString: '{"type":"chat"}' } })).toBe(
      false,
    );
    expect(isFixRequest({ data: { dataString: "not json" } })).toBe(false);
    expect(isFixRequest(null)).toBe(false);
  });
});
