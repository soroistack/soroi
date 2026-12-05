import type { OsrmStep } from "~/features/routing/server/osrm";
import { describe, expect, it } from "vitest";
import { osrmNavRoute } from "~/features/routing/server/osrm";

function step(
  type: string,
  name: string,
  coordinates: [number, number][],
  extra: Partial<OsrmStep["maneuver"]> = {},
): OsrmStep {
  return {
    distance: 100,
    duration: 10,
    name,
    geometry: { coordinates },
    maneuver: { type, ...extra },
  };
}

describe("osrm", () => {
  it("turns OSRM steps into our maneuvers on one joined line", () => {
    const route = osrmNavRoute(
      {
        distance: 400,
        duration: 40,
        legs: [
          {
            steps: [
              step("depart", "Rue Neuve", [
                [4.35, 50.85],
                [4.351, 50.85],
              ]),
              step(
                "turn",
                "Boulevard Anspach",
                [
                  [4.351, 50.85],
                  [4.351, 50.851],
                ],
                { modifier: "left" },
              ),
              step(
                "roundabout",
                "Place Rogier",
                [
                  [4.351, 50.851],
                  [4.352, 50.852],
                ],
                { modifier: "right", exit: 2 },
              ),
              step(
                "exit roundabout",
                "Place Rogier",
                [
                  [4.352, 50.852],
                  [4.353, 50.852],
                ],
                { modifier: "right" },
              ),
              step("arrive", "", [
                [4.353, 50.852],
                [4.353, 50.852],
              ]),
            ],
          },
        ],
      },
      "car",
    );
    expect(route.coordinates).toHaveLength(6);
    expect(route.maneuvers.map((m) => m.type)).toEqual([
      "depart",
      "left",
      "roundabout",
      "arrive",
    ]);
    expect(route.maneuvers.map((m) => m.at)).toEqual([0, 1, 2, 5]);
    expect(route.maneuvers[2]).toMatchObject({ exit: 2, distance: 200 });
    expect(route.durationFreeFlow).toBe(40);
  });

  it("keeps one depart and one arrive over several legs", () => {
    const leg = {
      steps: [
        step("depart", "A", [
          [0, 0],
          [0, 0.001],
        ]),
        step("arrive", "", [
          [0, 0.001],
          [0, 0.001],
        ]),
      ],
    };
    const route = osrmNavRoute(
      { distance: 200, duration: 20, legs: [leg, leg] },
      "foot",
    );
    expect(route.maneuvers.map((m) => m.type)).toEqual(["depart", "arrive"]);
  });
});
