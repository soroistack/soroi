import { describe, expect, it } from "vitest";
import { movingSeconds, windowRatio } from "~/features/traffic/server/tracks";

const bus = { kind: "bus" as const, speedFactor: 0.75 };

describe("windowRatio", () => {
  it("takes one bus stop out of the time", () => {
    // Moves 100 m, stands 30 s at a stop, moves 100 m: 200 m in 40 s of driving.
    const fixes = [
      { position: [24.75, 59.43] as [number, number], time: 0 },
      { position: [24.7518, 59.43] as [number, number], time: 10_000 },
      { position: [24.7518, 59.43] as [number, number], time: 40_000 },
      { position: [24.7536, 59.43] as [number, number], time: 50_000 },
    ];
    expect(movingSeconds(fixes).seconds).toBe(20);
    const ratio = windowRatio(
      { vehicle: "bus:1", fixes, source: bus },
      { line: [], distance: 200, freeFlowSeconds: 20 },
    );
    expect(ratio).toBeCloseTo(1 / 0.75, 2);
  });

  it("ignores a vehicle that did not move", () => {
    const fixes = [
      { position: [24.75, 59.43] as [number, number], time: 0 },
      { position: [24.75, 59.43] as [number, number], time: 60_000 },
    ];
    expect(
      windowRatio(
        { vehicle: "bus:1", fixes, source: bus },
        { line: [], distance: 50, freeFlowSeconds: 5 },
      ),
    ).toBeNull();
  });
});
