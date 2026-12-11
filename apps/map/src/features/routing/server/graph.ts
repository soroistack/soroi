import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import type { LngLat, TravelMode } from "@soroi/map-nav";
import { env } from "~/platform/env";

// The road graph that `pnpm data:routing` builds with builder/src/graph.rs. Nodes are
// junctions. An edge is the road between two junctions. A "state" is an edge in one
// direction: edge * 2 for from → to, edge * 2 + 1 for to → from.

export const FLAG_ROUNDABOUT = 1;
export const FLAG_FERRY = 2;
export const FLAG_SMALL_CAR = 4;
export const FLAG_SMALL_ANY = 8;
export const FLAG_LINK = 16;
export const NODE_CAR_BARRIER = 1;

/** The arrays as the builder writes them. */
export type RawGraph = {
  nodeLon: Int32Array;
  nodeLat: Int32Array;
  nodeFlags: Uint8Array;
  edgeFrom: Uint32Array;
  edgeTo: Uint32Array;
  edgeLength: Float32Array;
  geomStart: Uint32Array;
  edgeName: Uint32Array;
  carFwd: Uint8Array;
  carBwd: Uint8Array;
  bikeFwd: Uint8Array;
  bikeBwd: Uint8Array;
  foot: Uint8Array;
  maxspeed: Uint8Array;
  roadClass: Uint8Array;
  flags: Uint8Array;
  geomLon: Int32Array;
  geomLat: Int32Array;
  restrictionFrom: Uint32Array;
  restrictionVia: Uint32Array;
  restrictionTo: Uint32Array;
  restrictionOnly: Uint8Array;
  names: string[];
};

type Restriction = { only: number | null; banned: number[] };

export type Graph = RawGraph & {
  nodeCount: number;
  edgeCount: number;
  // Outgoing states of each node: adjStates[adjOffsets[v] .. adjOffsets[v + 1]].
  adjOffsets: Uint32Array;
  adjStates: Uint32Array;
  // Compass bearing of each edge where it leaves `from` and where it reaches `to`.
  bearingStart: Float32Array;
  bearingEnd: Float32Array;
  restrictions: Map<number, Restriction>;
  // Fastest speed per mode in m/s, for the A* estimate.
  topSpeed: Record<TravelMode, number>;
  grid: Grid;
};

export type Grid = {
  minLng: number;
  minLat: number;
  cols: number;
  rows: number;
  offsets: Uint32Array;
  edges: Uint32Array;
};

export const CELL_LAT = 0.002;
export const CELL_LNG = 0.004;

export function routingUnavailable(
  message = "The routing graph is not built yet.",
) {
  return Object.assign(new Error(message), { unavailable: true });
}

export function isRoutingUnavailable(error: unknown) {
  return error instanceof Error && "unavailable" in error;
}

export function restrictionKey(fromEdge: number, via: number) {
  return fromEdge * 2 ** 24 + via;
}

export function nodePoint(graph: RawGraph, node: number): LngLat {
  return [graph.nodeLon[node]! / 1e7, graph.nodeLat[node]! / 1e7];
}

/** The shape of an edge from `from` to `to`, ends included. */
export function edgePoints(graph: RawGraph, edge: number): LngLat[] {
  const points: LngLat[] = [nodePoint(graph, graph.edgeFrom[edge]!)];
  for (let i = graph.geomStart[edge]!; i < graph.geomStart[edge + 1]!; i++)
    points.push([graph.geomLon[i]! / 1e7, graph.geomLat[i]! / 1e7]);
  points.push(nodePoint(graph, graph.edgeTo[edge]!));
  return points;
}

/** Speed in km/h of a state for a mode. 0 when the mode may not use it. */
export function stateSpeed(
  graph: RawGraph,
  state: number,
  mode: TravelMode,
): number {
  const edge = state >>> 1;
  const backward = state & 1;
  if (mode === "car") return (backward ? graph.carBwd : graph.carFwd)[edge]!;
  if (mode === "bike") return (backward ? graph.bikeBwd : graph.bikeFwd)[edge]!;
  return graph.foot[edge]!;
}

export function usable(graph: RawGraph, edge: number, mode: TravelMode) {
  return (
    stateSpeed(graph, edge * 2, mode) > 0 ||
    stateSpeed(graph, edge * 2 + 1, mode) > 0
  );
}

/** The node a state arrives at. */
export function headNode(graph: RawGraph, state: number) {
  return state & 1 ? graph.edgeFrom[state >>> 1]! : graph.edgeTo[state >>> 1]!;
}

export function tailNode(graph: RawGraph, state: number) {
  return state & 1 ? graph.edgeTo[state >>> 1]! : graph.edgeFrom[state >>> 1]!;
}

/** Bearing of a state as it leaves its tail node. */
export function bearingOut(graph: Graph, state: number) {
  const edge = state >>> 1;
  return state & 1
    ? (graph.bearingEnd[edge]! + 180) % 360
    : graph.bearingStart[edge]!;
}

/** Bearing of a state as it reaches its head node. */
export function bearingIn(graph: Graph, state: number) {
  const edge = state >>> 1;
  return state & 1
    ? (graph.bearingStart[edge]! + 180) % 360
    : graph.bearingEnd[edge]!;
}

function bearingOf(a: LngLat, b: LngLat) {
  const scale = Math.cos((a[1] * Math.PI) / 180);
  const angle = Math.atan2((b[0] - a[0]) * scale, b[1] - a[1]);
  return ((angle * 180) / Math.PI + 360) % 360;
}

function buildGrid(graph: RawGraph): Grid {
  let [minLng, minLat, maxLng, maxLat] = [180, 90, -180, -90];
  for (let v = 0; v < graph.nodeLon.length; v++) {
    const lng = graph.nodeLon[v]! / 1e7;
    const lat = graph.nodeLat[v]! / 1e7;
    minLng = Math.min(minLng, lng);
    maxLng = Math.max(maxLng, lng);
    minLat = Math.min(minLat, lat);
    maxLat = Math.max(maxLat, lat);
  }
  const cols = Math.max(1, Math.ceil((maxLng - minLng) / CELL_LNG) + 1);
  const rows = Math.max(1, Math.ceil((maxLat - minLat) / CELL_LAT) + 1);
  const counts = new Uint32Array(cols * rows + 1);

  // Calls `visit` with each cell that an edge's bounding box per segment touches.
  const eachCell = (edge: number, visit: (cell: number) => void) => {
    const points = edgePoints(graph, edge);
    let last = -1;
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1]!;
      const [bx, by] = points[i]!;
      const c0 = Math.floor((Math.min(ax, bx) - minLng) / CELL_LNG);
      const c1 = Math.floor((Math.max(ax, bx) - minLng) / CELL_LNG);
      const r0 = Math.floor((Math.min(ay, by) - minLat) / CELL_LAT);
      const r1 = Math.floor((Math.max(ay, by) - minLat) / CELL_LAT);
      for (let r = r0; r <= r1; r++)
        for (let c = c0; c <= c1; c++) {
          const cell = r * cols + c;
          if (cell !== last) visit(cell);
          last = cell;
        }
    }
  };

  const edgeCount = graph.edgeFrom.length;
  const seen = new Set<number>();
  for (let e = 0; e < edgeCount; e++) {
    seen.clear();
    eachCell(e, (cell) => {
      if (!seen.has(cell)) {
        seen.add(cell);
        counts[cell + 1]!++;
      }
    });
  }
  for (let i = 1; i < counts.length; i++) counts[i]! += counts[i - 1]!;
  const offsets = counts;
  const fill = offsets.slice(0, -1);
  const edges = new Uint32Array(offsets.at(-1)!);
  for (let e = 0; e < edgeCount; e++) {
    seen.clear();
    eachCell(e, (cell) => {
      if (!seen.has(cell)) {
        seen.add(cell);
        edges[fill[cell]!++] = e;
      }
    });
  }
  return { minLng, minLat, cols, rows, offsets, edges };
}

/** Adds the lookups the router needs to the raw arrays. */
export function indexGraph(raw: RawGraph): Graph {
  const nodeCount = raw.nodeLon.length;
  const edgeCount = raw.edgeFrom.length;

  const adjOffsets = new Uint32Array(nodeCount + 1);
  for (let e = 0; e < edgeCount; e++) {
    adjOffsets[raw.edgeFrom[e]! + 1]!++;
    adjOffsets[raw.edgeTo[e]! + 1]!++;
  }
  for (let v = 1; v <= nodeCount; v++) adjOffsets[v]! += adjOffsets[v - 1]!;
  const fill = adjOffsets.slice(0, -1);
  const adjStates = new Uint32Array(edgeCount * 2);
  for (let e = 0; e < edgeCount; e++) {
    adjStates[fill[raw.edgeFrom[e]!]!++] = e * 2;
    adjStates[fill[raw.edgeTo[e]!]!++] = e * 2 + 1;
  }

  const bearingStart = new Float32Array(edgeCount);
  const bearingEnd = new Float32Array(edgeCount);
  for (let e = 0; e < edgeCount; e++) {
    const points = edgePoints(raw, e);
    bearingStart[e] = bearingOf(points[0]!, points[1]!);
    bearingEnd[e] = bearingOf(points.at(-2)!, points.at(-1)!);
  }

  const restrictions = new Map<number, Restriction>();
  for (let i = 0; i < raw.restrictionFrom.length; i++) {
    const key = restrictionKey(raw.restrictionFrom[i]!, raw.restrictionVia[i]!);
    const entry = restrictions.get(key) ?? { only: null, banned: [] };
    if (raw.restrictionOnly[i]) entry.only = raw.restrictionTo[i]!;
    else entry.banned.push(raw.restrictionTo[i]!);
    restrictions.set(key, entry);
  }

  const top = (a: Uint8Array, b?: Uint8Array) => {
    let most = 1;
    for (let e = 0; e < edgeCount; e++)
      most = Math.max(most, a[e]!, b ? b[e]! : 0);
    return most / 3.6;
  };

  return {
    ...raw,
    nodeCount,
    edgeCount,
    adjOffsets,
    adjStates,
    bearingStart,
    bearingEnd,
    restrictions,
    topSpeed: {
      car: top(raw.carFwd, raw.carBwd),
      bike: top(raw.bikeFwd, raw.bikeBwd),
      foot: top(raw.foot),
    },
    grid: buildGrid(raw),
  };
}

/** Reads the builder's file format. See `write` in builder/src/graph.rs. */
export function parseGraph(bytes: Uint8Array): RawGraph {
  // A copy, so the typed arrays start at 4-byte aligned offsets.
  const buffer = new Uint8Array(bytes).buffer;
  const magic = new TextDecoder().decode(new Uint8Array(buffer, 0, 4));
  if (magic !== "SMG1") throw new Error("Not a Soroi Map graph file.");
  const header = new Uint32Array(buffer, 4, 6);
  const [nodes, edges, geom, restrictions, nameCount, nameBytes] =
    header as unknown as number[];
  let offset = 4 + 6 * 4;
  const take = <T>(
    Kind: {
      new (b: ArrayBuffer, o: number, n: number): T;
      BYTES_PER_ELEMENT: number;
    },
    count: number,
  ): T => {
    const array = new Kind(buffer, offset, count);
    offset += Math.ceil((count * Kind.BYTES_PER_ELEMENT) / 4) * 4;
    return array;
  };
  const nodeLon = take(Int32Array, nodes!);
  const nodeLat = take(Int32Array, nodes!);
  const nodeFlags = take(Uint8Array, nodes!);
  const edgeFrom = take(Uint32Array, edges!);
  const edgeTo = take(Uint32Array, edges!);
  const edgeLength = take(Float32Array, edges!);
  const geomStart = take(Uint32Array, edges! + 1);
  const edgeName = take(Uint32Array, edges!);
  const carFwd = take(Uint8Array, edges!);
  const carBwd = take(Uint8Array, edges!);
  const bikeFwd = take(Uint8Array, edges!);
  const bikeBwd = take(Uint8Array, edges!);
  const foot = take(Uint8Array, edges!);
  const maxspeed = take(Uint8Array, edges!);
  const roadClass = take(Uint8Array, edges!);
  const flags = take(Uint8Array, edges!);
  const geomLon = take(Int32Array, geom!);
  const geomLat = take(Int32Array, geom!);
  const restrictionFrom = take(Uint32Array, restrictions!);
  const restrictionVia = take(Uint32Array, restrictions!);
  const restrictionTo = take(Uint32Array, restrictions!);
  const restrictionOnly = take(Uint8Array, restrictions!);
  const nameOffsets = take(Uint32Array, nameCount! + 1);
  const nameData = new Uint8Array(buffer, offset, nameBytes!);
  const decoder = new TextDecoder();
  const names = Array.from({ length: nameCount! }, (_, i) =>
    decoder.decode(nameData.subarray(nameOffsets[i]!, nameOffsets[i + 1]!)),
  );
  return {
    nodeLon,
    nodeLat,
    nodeFlags,
    edgeFrom,
    edgeTo,
    edgeLength,
    geomStart,
    edgeName,
    carFwd,
    carBwd,
    bikeFwd,
    bikeBwd,
    foot,
    maxspeed,
    roadClass,
    flags,
    geomLon,
    geomLat,
    restrictionFrom,
    restrictionVia,
    restrictionTo,
    restrictionOnly,
    names,
  };
}

type Loaded = { graph: Graph; mtime: number; checkedAt: number };

// One graph per process, kept on globalThis so dev reloads do not load it again.
const store = globalThis as typeof globalThis & { __soroiMapGraph?: Loaded };

/** The road graph. Loads on first use and again within 10 s after a rebuild. */
export function routingGraph(): Graph {
  const path = resolve(env.MAP_DATA_DIR, env.MAP_GRAPH);
  const loaded = store.__soroiMapGraph;
  const now = Date.now();
  if (loaded && now - loaded.checkedAt < 10_000) return loaded.graph;
  const mtime = statSync(path, { throwIfNoEntry: false })?.mtimeMs;
  if (mtime === undefined) {
    if (loaded) return loaded.graph;
    throw routingUnavailable(
      "The routing graph is not built yet. Run pnpm data:routing.",
    );
  }
  if (loaded && loaded.mtime === mtime) {
    loaded.checkedAt = now;
    return loaded.graph;
  }
  const graph = indexGraph(parseGraph(readFileSync(path)));
  store.__soroiMapGraph = { graph, mtime, checkedAt: now };
  return graph;
}
