import type { LngLat } from "@soroi/map-nav";
import type { Graph } from "~/features/routing/server/graph";
import { indexGraph } from "~/features/routing/server/graph";

type FixtureEdge = {
  from: number;
  to: number;
  name: string;
  // km/h forward and backward for cars. Bikes and walkers may use every edge both ways.
  car: [number, number];
  maxspeed?: number;
  flags?: number;
};

/** A small road graph for tests, laid out by hand. Edge lengths follow the coordinates. */
export function fixtureGraph(
  nodes: LngLat[],
  edges: FixtureEdge[],
  restrictions: {
    from: number;
    via: number;
    to: number;
    only?: boolean;
  }[] = [],
): Graph {
  const names = ["", ...new Set(edges.map((e) => e.name))];
  const metres = (a: LngLat, b: LngLat) => {
    const scale = Math.cos((a[1] * Math.PI) / 180);
    return Math.hypot((b[0] - a[0]) * scale, b[1] - a[1]) * 111_320;
  };
  const u8 = (pick: (e: FixtureEdge) => number) => Uint8Array.from(edges, pick);
  return indexGraph({
    nodeLon: Int32Array.from(nodes, (n) => Math.round(n[0] * 1e7)),
    nodeLat: Int32Array.from(nodes, (n) => Math.round(n[1] * 1e7)),
    nodeFlags: new Uint8Array(nodes.length),
    edgeFrom: Uint32Array.from(edges, (e) => e.from),
    edgeTo: Uint32Array.from(edges, (e) => e.to),
    edgeLength: Float32Array.from(edges, (e) =>
      metres(nodes[e.from]!, nodes[e.to]!),
    ),
    geomStart: new Uint32Array(edges.length + 1),
    edgeName: Uint32Array.from(edges, (e) => names.indexOf(e.name)),
    carFwd: u8((e) => e.car[0]),
    carBwd: u8((e) => e.car[1]),
    bikeFwd: u8(() => 18),
    bikeBwd: u8(() => 18),
    foot: u8(() => 5),
    maxspeed: u8((e) => e.maxspeed ?? 0),
    roadClass: u8(() => 6),
    flags: u8((e) => e.flags ?? 0),
    geomLon: new Int32Array(0),
    geomLat: new Int32Array(0),
    restrictionFrom: Uint32Array.from(restrictions, (r) => r.from),
    restrictionVia: Uint32Array.from(restrictions, (r) => r.via),
    restrictionTo: Uint32Array.from(restrictions, (r) => r.to),
    restrictionOnly: Uint8Array.from(restrictions, (r) => (r.only ? 1 : 0)),
    names,
  });
}

// A junction at node 1: Narva mnt runs west to east, Pirita tee goes north, one-way
// Kaupmehe comes up from the south, and a side street joins the east end to the north end.
export const NODES: LngLat[] = [
  [24.7, 59.43],
  [24.71, 59.43],
  [24.72, 59.43],
  [24.71, 59.435],
  [24.71, 59.425],
];

export const EDGES: FixtureEdge[] = [
  { from: 0, to: 1, name: "Narva mnt", car: [50, 50], maxspeed: 50 },
  { from: 1, to: 2, name: "Narva mnt", car: [50, 50], maxspeed: 50 },
  { from: 1, to: 3, name: "Pirita tee", car: [50, 50] },
  { from: 4, to: 1, name: "Kaupmehe", car: [30, 0] },
  { from: 2, to: 3, name: "Side", car: [30, 30] },
];
