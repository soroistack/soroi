import type { GhPath } from "~/features/routing/server/graphhopper";
import { describe, expect, it } from "vitest";
import {
  freeFlowSeconds,
  toManeuvers,
  toSpeedLimits,
} from "~/features/routing/server/graphhopper";

const path: GhPath = {
  distance: 1000,
  time: 120_000,
  points: {
    coordinates: [
      [24.7, 59.43],
      [24.709, 59.43],
      [24.718, 59.43],
    ],
  },
  instructions: [
    {
      distance: 510,
      time: 40_000,
      sign: 0,
      interval: [0, 1],
      street_name: "Narva mnt",
    },
    {
      distance: 510,
      time: 80_000,
      sign: 2,
      interval: [1, 2],
      street_name: "Pirita tee",
    },
    { distance: 0, time: 0, sign: 4, interval: [2, 2] },
  ],
  details: {
    max_speed: [
      [0, 1, 50],
      [1, 2, null],
    ],
    average_speed: [[0, 2, 45]],
    // The second edge is slowed by traffic: 80 s instead of about 41 s.
    time: [
      [0, 1, 40_000],
      [1, 2, 80_000],
    ],
  },
};

describe("GraphHopper paths", () => {
  it("turns instructions into maneuvers", () => {
    expect(toManeuvers(path).map((m) => [m.type, m.street, m.at])).toEqual([
      ["depart", "Narva mnt", 0],
      ["right", "Pirita tee", 1],
      ["arrive", "", 2],
    ]);
  });

  it("keeps known speed limits only", () => {
    expect(toSpeedLimits(path)).toEqual([{ from: 0, to: 1, kmh: 50 }]);
  });

  it("takes the traffic delay out for the free-flow time", () => {
    const free = freeFlowSeconds(path);
    expect(free).toBeGreaterThan(75);
    expect(free).toBeLessThan(85);
  });
});
