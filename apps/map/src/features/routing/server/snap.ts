import type { LngLat, TravelMode } from "@soroi/map-nav";
import type { Graph } from "~/features/routing/server/graph";
import {
  CELL_LAT,
  CELL_LNG,
  edgePoints,
  FLAG_SMALL_ANY,
  FLAG_SMALL_CAR,
  usable,
} from "~/features/routing/server/graph";

const METRES_PER_DEGREE = 111_320;

/** A point on an edge. `fraction` runs from the edge's `from` node (0) to `to` (1). */
export type Snap = {
  edge: number;
  fraction: number;
  point: LngLat;
  // Metres from the asked point to the road.
  distance: number;
  // Compass bearing of the edge at the point, from → to.
  bearing: number;
};

export type Candidate = Snap;

/** Every edge with a segment within `radius` metres, at its closest point. */
export function edgesNear(
  graph: Graph,
  point: LngLat,
  radius: number,
  accept: (edge: number) => boolean,
): Candidate[] {
  const { grid } = graph;
  const scale = Math.cos((point[1] * Math.PI) / 180);
  const reachLat = radius / METRES_PER_DEGREE;
  const reachLng = reachLat / scale;
  const c0 = Math.max(
    0,
    Math.floor((point[0] - reachLng - grid.minLng) / CELL_LNG),
  );
  const c1 = Math.min(
    grid.cols - 1,
    Math.floor((point[0] + reachLng - grid.minLng) / CELL_LNG),
  );
  const r0 = Math.max(
    0,
    Math.floor((point[1] - reachLat - grid.minLat) / CELL_LAT),
  );
  const r1 = Math.min(
    grid.rows - 1,
    Math.floor((point[1] + reachLat - grid.minLat) / CELL_LAT),
  );
  const seen = new Set<number>();
  const out: Candidate[] = [];
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const cell = r * grid.cols + c;
      for (let i = grid.offsets[cell]!; i < grid.offsets[cell + 1]!; i++) {
        const edge = grid.edges[i]!;
        if (seen.has(edge)) continue;
        seen.add(edge);
        if (!accept(edge)) continue;
        const near = closestOnEdge(graph, edge, point, scale);
        if (near.distance <= radius) out.push(near);
      }
    }
  }
  return out.sort((a, b) => a.distance - b.distance);
}

function closestOnEdge(
  graph: Graph,
  edge: number,
  p: LngLat,
  scale: number,
): Candidate {
  const points = edgePoints(graph, edge);
  const lengths: number[] = [];
  let total = 0;
  let best = { distance: Infinity, along: 0, point: points[0]!, bearing: 0 };
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const dx = (b[0] - a[0]) * scale;
    const dy = b[1] - a[1];
    const length2 = dx * dx + dy * dy;
    const t =
      length2 === 0
        ? 0
        : Math.max(
            0,
            Math.min(
              1,
              ((p[0] - a[0]) * scale * dx + (p[1] - a[1]) * dy) / length2,
            ),
          );
    const x = a[0] + (b[0] - a[0]) * t;
    const y = a[1] + (b[1] - a[1]) * t;
    const distance =
      Math.hypot((p[0] - x) * scale, p[1] - y) * METRES_PER_DEGREE;
    const length = Math.sqrt(length2);
    if (distance < best.distance) {
      const angle = (Math.atan2(dx, dy) * 180) / Math.PI;
      best = {
        distance,
        along: total + length * t,
        point: [x, y],
        bearing: (angle + 360) % 360,
      };
    }
    lengths.push(length);
    total += length;
  }
  return {
    edge,
    fraction: total === 0 ? 0 : best.along / total,
    point: best.point,
    distance: best.distance,
    bearing: best.bearing,
  };
}

/**
 * The closest road a mode may use. Roads on small cut-off pieces (a parking lot with no
 * mapped exit) only count when nothing else is within 300 m, so routes do not get stuck.
 */
export function snap(
  graph: Graph,
  point: LngLat,
  mode: TravelMode,
): Snap | null {
  const small = mode === "car" ? FLAG_SMALL_CAR : FLAG_SMALL_ANY;
  for (const radius of [50, 300, 1500]) {
    const found = edgesNear(graph, point, radius, (edge) =>
      usable(graph, edge, mode),
    );
    const connected = found.find((c) => !(graph.flags[c.edge]! & small));
    if (connected) return connected;
    if (radius === 1500 && found[0]) return found[0];
  }
  return null;
}
