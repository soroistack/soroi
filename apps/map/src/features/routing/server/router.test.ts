import type { LngLat } from "@soroi/map-nav";
import { describe, expect, it } from "vitest";
import {
  EDGES,
  fixtureGraph,
  NODES,
} from "~/features/routing/server/graph-fixture";
import { toNavRoute } from "~/features/routing/server/route";
import { search } from "~/features/routing/server/search";
import { snap } from "~/features/routing/server/snap";
import { matchOnGraph } from "~/features/traffic/server/matching";
import { trafficFactors } from "~/features/traffic/server/traffic-model";

const graph = fixtureGraph(NODES, EDGES);
const west: LngLat = [24.703, 59.43];
const east: LngLat = [24.717, 59.43];
const north: LngLat = [24.71, 59.433];

function route(from: LngLat, to: LngLat, g = graph) {
  const a = snap(g, from, "car")!;
  const b = snap(g, to, "car")!;
  const found = search(g, a, b, { mode: "car" });
  return found && toNavRoute(g, [found.pieces], "car", undefined, []);
}

describe("router", () => {
  it("snaps a point to the nearest road", () => {
    const s = snap(graph, [24.703, 59.4301], "car")!;
    expect(s.edge).toBe(0);
    expect(s.fraction).toBeCloseTo(0.3, 2);
    expect(s.distance).toBeLessThan(15);
  });

  it("goes straight along one street without a turn", () => {
    const r = route(west, east)!;
    expect(r.maneuvers.map((m) => m.type)).toEqual(["depart", "arrive"]);
    expect(r.maneuvers[0]!.street).toBe("Narva mnt");
    expect(r.distance).toBeCloseTo(
      0.014 * 111_320 * Math.cos((59.43 * Math.PI) / 180),
      -1,
    );
    expect(r.speedLimits).toEqual([
      { from: 0, to: r.coordinates.length - 1, kmh: 50 },
    ]);
  });

  it("turns left from Narva mnt into Pirita tee", () => {
    const r = route(west, north)!;
    expect(r.maneuvers.map((m) => [m.type, m.street])).toEqual([
      ["depart", "Narva mnt"],
      ["left", "Pirita tee"],
      ["arrive", ""],
    ]);
    const total = r.maneuvers.reduce((sum, m) => sum + m.distance, 0);
    expect(total).toBeCloseTo(r.distance, 3);
  });

  it("never drives against a one-way street", () => {
    expect(route(north, [24.71, 59.427])).toBeNull();
    expect(route([24.71, 59.427], north)).not.toBeNull();
  });

  it("obeys a no-left-turn rule by going around", () => {
    const strict = fixtureGraph(NODES, EDGES, [{ from: 0, via: 1, to: 2 }]);
    const r = route(west, north, strict)!;
    const streets = r.maneuvers.map((m) => m.street);
    expect(streets).toContain("Side");
  });

  it("slows the roads under a closure in both directions", () => {
    const factors = trafficFactors(
      graph,
      [
        {
          id: "1",
          kind: "closure",
          position: [24.715, 59.43],
          line: [
            [24.711, 59.43],
            [24.719, 59.43],
          ],
          title: "",
          detail: "",
          kmh: null,
          until: null,
          source: "tarktee",
        },
      ],
      [],
    );
    expect(factors.get(2)).toBeGreaterThan(30);
    expect(factors.get(3)).toBeGreaterThan(30);
    expect(factors.has(4)).toBe(false);
  });

  it("matches a GPS track to the roads it follows", () => {
    const drive = matchOnGraph(graph, [
      { position: [24.702, 59.4301], time: 0 },
      { position: [24.709, 59.4299], time: 10_000 },
      { position: [24.716, 59.4301], time: 20_000 },
    ])!;
    expect(drive.distance).toBeGreaterThan(700);
    expect(drive.distance).toBeLessThan(900);
    expect(drive.freeFlowSeconds).toBeGreaterThan(50);
  });
});
