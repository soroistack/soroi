import type { RoadEvent } from "~/features/traffic/road-event";
import { describe, expect, it } from "vitest";
import { trafficModel } from "~/features/traffic/server/traffic-model";

const closure: RoadEvent = {
  id: "1",
  kind: "closure",
  position: [24.7, 59.43],
  line: [
    [24.7, 59.43],
    [24.71, 59.43],
    [24.72, 59.431],
  ],
  title: "Tee suletud",
  detail: "",
  kmh: null,
  until: null,
  source: "tarktee",
};

describe("trafficModel", () => {
  it("is null on clear roads", () => {
    expect(trafficModel([], [])).toBeNull();
  });

  it("makes one area per class, with a box per line segment", () => {
    const model = trafficModel(
      [closure],
      [{ line: closure.line!, level: "slow", ratio: 0.5, observations: 3 }],
    )!;
    expect(model.areas.features.map((f) => f.id)).toEqual(["closed", "slow"]);
    expect(model.areas.features[0]!.geometry.coordinates).toHaveLength(2);
    expect(model.speed).toEqual([
      { if: "in_closed", multiply_by: "0.02" },
      { if: "in_slow", multiply_by: "0.5" },
    ]);
  });
});
