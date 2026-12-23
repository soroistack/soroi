import type {
  LngLat,
  NavRoute,
  RouteCamera,
  SpeedLimit,
  TravelMode,
} from "@soroi/map-nav";
import type { Graph } from "~/features/routing/server/graph";
import type { Piece } from "~/features/routing/server/search";
import type { RoadEvent } from "~/features/traffic/road-event";
import { edgePoints, stateSpeed } from "~/features/routing/server/graph";
import { maneuvers } from "~/features/routing/server/maneuvers";
import { turnCost } from "~/features/routing/server/search";

/** One piece of a route with what the maneuvers and speed limits need. */
export type Step = {
  state: number;
  // Index range in the route's coordinates.
  start: number;
  end: number;
  distance: number;
  duration: number;
  freeFlow: number;
  // Seconds of the turn into this step.
  turn: number;
  // A stop between legs comes right before this step.
  afterStop: boolean;
};

function planarLengths(points: LngLat[]) {
  const scale = Math.cos((points[0]![1] * Math.PI) / 180);
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1]!;
    const [bx, by] = points[i]!;
    lengths.push(lengths[i - 1]! + Math.hypot((bx - ax) * scale, by - ay));
  }
  return lengths;
}

function pointAt(points: LngLat[], lengths: number[], target: number): LngLat {
  for (let i = 1; i < points.length; i++) {
    if (lengths[i]! >= target) {
      const span = lengths[i]! - lengths[i - 1]!;
      const t = span === 0 ? 0 : (target - lengths[i - 1]!) / span;
      const [ax, ay] = points[i - 1]!;
      const [bx, by] = points[i]!;
      return [ax + (bx - ax) * t, ay + (by - ay) * t];
    }
  }
  return points.at(-1)!;
}

/** The shape of a piece in its direction of travel. */
export function piecePoints(graph: Graph, piece: Piece): LngLat[] {
  const points = edgePoints(graph, piece.state >>> 1);
  if (piece.state & 1) points.reverse();
  if (piece.from <= 0 && piece.to >= 1) return points;
  const lengths = planarLengths(points);
  const total = lengths.at(-1)!;
  const a = piece.from * total;
  const b = piece.to * total;
  const out: LngLat[] = [pointAt(points, lengths, a)];
  for (let i = 1; i < points.length - 1; i++)
    if (lengths[i]! > a && lengths[i]! < b) out.push(points[i]!);
  out.push(pointAt(points, lengths, b));
  return out;
}

function round(p: LngLat): LngLat {
  return [Math.round(p[0] * 1e6) / 1e6, Math.round(p[1] * 1e6) / 1e6];
}

function camerasNear(line: LngLat[], cameras: RoadEvent[]): RouteCamera[] {
  let [minLng, minLat, maxLng, maxLat] = [180, 90, -180, -90];
  for (const [lng, lat] of line) {
    minLng = Math.min(minLng, lng);
    maxLng = Math.max(maxLng, lng);
    minLat = Math.min(minLat, lat);
    maxLat = Math.max(maxLat, lat);
  }
  const pad = 0.002;
  return cameras
    .filter(
      ({ position: [lng, lat] }) =>
        lng >= minLng - pad &&
        lng <= maxLng + pad &&
        lat >= minLat - pad &&
        lat <= maxLat + pad,
    )
    .map((camera) => ({ position: camera.position, kmh: camera.kmh }));
}

/** Coordinates and steps for legs of pieces, joined at the stops. */
export function walk(
  graph: Graph,
  legs: Piece[][],
  mode: TravelMode,
  slow?: Map<number, number>,
) {
  const coordinates: LngLat[] = [];
  const steps: Step[] = [];
  for (const [legIndex, leg] of legs.entries()) {
    for (const [i, piece] of leg.entries()) {
      if (piece.to <= piece.from && leg.length > 1) continue;
      const points = piecePoints(graph, piece).map(round);
      const start = Math.max(0, coordinates.length - 1);
      if (!coordinates.length) coordinates.push(points[0]!);
      coordinates.push(...points.slice(1));
      const edge = piece.state >>> 1;
      const distance = graph.edgeLength[edge]! * (piece.to - piece.from);
      const speed = stateSpeed(graph, piece.state, mode) / 3.6;
      const freeFlow = distance / speed;
      const previous = steps.at(-1);
      const turn =
        i > 0 && previous
          ? turnCost(graph, previous.state, piece.state, mode)
          : 0;
      steps.push({
        state: piece.state,
        start,
        end: coordinates.length - 1,
        distance,
        duration: freeFlow * (slow?.get(piece.state) ?? 1) + turn,
        freeFlow: freeFlow + turn,
        turn,
        afterStop: legIndex > 0 && i === 0,
      });
    }
  }
  return { coordinates, steps };
}

function speedLimits(graph: Graph, steps: Step[]): SpeedLimit[] {
  const out: SpeedLimit[] = [];
  for (const step of steps) {
    const kmh = graph.maxspeed[step.state >>> 1]!;
    if (!kmh || step.end <= step.start) continue;
    const last = out.at(-1);
    if (last && last.kmh === kmh && last.to === step.start) last.to = step.end;
    else out.push({ from: step.start, to: step.end, kmh });
  }
  return out;
}

export function toNavRoute(
  graph: Graph,
  legs: Piece[][],
  mode: TravelMode,
  slow: Map<number, number> | undefined,
  cameras: RoadEvent[],
): NavRoute {
  const { coordinates, steps } = walk(graph, legs, mode, slow);
  const sum = (key: "distance" | "duration" | "freeFlow") =>
    steps.reduce((total, step) => total + step[key], 0);
  return {
    mode,
    coordinates,
    distance: sum("distance"),
    duration: sum("duration"),
    durationFreeFlow: sum("freeFlow"),
    maneuvers: maneuvers(graph, steps, mode, coordinates.length - 1),
    speedLimits: mode === "car" ? speedLimits(graph, steps) : [],
    cameras: mode === "car" ? camerasNear(coordinates, cameras) : [],
  };
}
