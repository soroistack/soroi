import type { LngLat, NavRoute, TravelMode } from "@soroi/map-nav";
import type { Graph } from "~/features/routing/server/graph";
import type { Piece, Weights } from "~/features/routing/server/search";
import type { Snap } from "~/features/routing/server/snap";
import type { RoadEvent } from "~/features/traffic/road-event";
import {
  isRoutingUnavailable,
  routingGraph,
} from "~/features/routing/server/graph";
import { osrmRoutes } from "~/features/routing/server/osrm";
import { toNavRoute } from "~/features/routing/server/route";
import { search } from "~/features/routing/server/search";
import { snap } from "~/features/routing/server/snap";
import { flowSegments, roadEvents } from "~/features/traffic/server/state";
import {
  currentTrafficFactors,
  trafficFactors,
} from "~/features/traffic/server/traffic-model";

export type RouteQuery = {
  points: LngLat[];
  mode: TravelMode;
  // The driver's heading at the first point, for a new route while driving.
  heading?: number;
  alternatives: boolean;
  departAt?: string;
  arriveBy?: string;
};

// Live jams say something about the next half hour only. Later trips use the road
// events that still hold then, on otherwise empty roads.
const LIVE_WINDOW_MS = 30 * 60_000;

const MAX_ROUTES = 3;
// An alternative may take this much longer than the best route, and share this much of it.
const LONGER_AT_MOST = 1.35;
const SHARED_AT_MOST = 0.7;
const PENALTY = 1.6;

function legsFor(graph: Graph, snaps: Snap[], weights: Weights) {
  const legs: Piece[][] = [];
  for (let i = 1; i < snaps.length; i++) {
    const leg = search(graph, snaps[i - 1]!, snaps[i]!, {
      ...weights,
      heading: i === 1 ? weights.heading : undefined,
    });
    if (!leg) throw new Error("No route between these places.");
    legs.push(leg.pieces);
  }
  return legs;
}

function edgeLengths(graph: Graph, pieces: Piece[]) {
  const lengths = new Map<number, number>();
  for (const piece of pieces) {
    const edge = piece.state >>> 1;
    const metres = graph.edgeLength[edge]! * (piece.to - piece.from);
    lengths.set(edge, (lengths.get(edge) ?? 0) + metres);
  }
  return lengths;
}

/**
 * Other good routes between two points. Each round makes the roads of the routes found so
 * far cost more and searches again. A new route counts when it is not much slower and
 * takes its own way for most of the trip.
 */
function alternatives(
  graph: Graph,
  from: Snap,
  to: Snap,
  weights: Weights,
  best: { pieces: Piece[]; route: NavRoute },
  build: (pieces: Piece[]) => NavRoute,
): NavRoute[] {
  const found = [best];
  const penalty = new Map<number, number>();
  let last = best.pieces;
  for (let round = 0; round < 4 && found.length < MAX_ROUTES; round++) {
    for (const piece of last) {
      const edge = piece.state >>> 1;
      penalty.set(edge, (penalty.get(edge) ?? 1) * PENALTY);
    }
    const next = search(graph, from, to, { ...weights, penalty });
    if (!next) break;
    last = next.pieces;
    const route = build(next.pieces);
    if (route.duration > best.route.duration * LONGER_AT_MOST + 60) continue;
    const mine = edgeLengths(graph, next.pieces);
    const distinct = found.every((other) => {
      const theirs = edgeLengths(graph, other.pieces);
      let shared = 0;
      for (const [edge, metres] of mine) if (theirs.has(edge)) shared += metres;
      return shared < route.distance * SHARED_AT_MOST;
    });
    if (distinct) found.push({ pieces: next.pieces, route });
  }
  return found.slice(1).map((f) => f.route);
}

type Traffic = {
  slow: Map<number, number> | undefined;
  cameras: RoadEvent[];
};

function trafficAt(graph: Graph, mode: TravelMode, start: number): Traffic {
  const live = Math.abs(start - Date.now()) < LIVE_WINDOW_MS;
  const events = roadEvents().filter(
    (event) => live || !event.until || Date.parse(event.until) > start,
  );
  const cameras = events.filter((event) => event.kind === "camera");
  if (mode !== "car") return { slow: undefined, cameras };
  const slow = live
    ? currentTrafficFactors(graph, events, flowSegments)
    : trafficFactors(graph, events, []);
  return { slow, cameras };
}

function plan(
  graph: Graph,
  query: RouteQuery,
  points: Snap[],
  traffic: Traffic,
): NavRoute[] {
  const weights: Weights = {
    mode: query.mode,
    slow: traffic.slow,
    heading: query.heading,
  };
  const build = (legs: Piece[][]) =>
    toNavRoute(graph, legs, query.mode, traffic.slow, traffic.cameras);
  const legs = legsFor(graph, points, weights);
  const best = build(legs);
  const routes = [best];
  if (query.alternatives && points.length === 2)
    routes.push(
      ...alternatives(
        graph,
        points[0]!,
        points[1]!,
        weights,
        { pieces: legs[0]!, route: best },
        (pieces) => build([pieces]),
      ),
    );
  return routes.sort((a, b) => a.duration - b.duration);
}

// Trips of 5 minutes or more get 20% extra, at most 3 minutes, so people arrive a little
// early rather than late. Traffic delay stays the same: free flow gets the same extra.
function withSpare(route: NavRoute): NavRoute {
  if (route.duration < 300) return route;
  const spare = Math.min(180, route.duration * 0.2);
  return {
    ...route,
    duration: route.duration + spare,
    durationFreeFlow: route.durationFreeFlow + spare,
  };
}

/** The trip times: from `arriveBy` back, else from `departAt` or now forward. */
function withTimes(planned: NavRoute[], query: RouteQuery): NavRoute[] {
  const routes = planned.map(withSpare);
  if (query.arriveBy) {
    const arrival = Date.parse(query.arriveBy);
    return routes.map((route) => ({
      ...route,
      departure: arrival - route.duration * 1000,
      arrival,
    }));
  }
  const departure = query.departAt ? Date.parse(query.departAt) : Date.now();
  return routes.map((route) => ({
    ...route,
    departure,
    arrival: departure + route.duration * 1000,
  }));
}

// Our graph and the points on it. Null when a point is outside it or it is not built.
function snapToGraph(query: RouteQuery) {
  let graph: Graph;
  try {
    graph = routingGraph();
  } catch (error) {
    if (isRoutingUnavailable(error)) return null;
    throw error;
  }
  const snaps = query.points.map((point) => snap(graph, point, query.mode));
  if (snaps.some((s) => !s)) return null;
  return { graph, points: snaps as Snap[] };
}

/**
 * Routes for the query, fastest first. Inside our graph (Estonia) the own router plans
 * with traffic. With `arriveBy` it plans once on the roads of that hour, then again with
 * live traffic when the start falls within the next half hour. Elsewhere the open OSRM
 * service plans, without traffic.
 */
export async function planRoutes(query: RouteQuery): Promise<NavRoute[]> {
  const local = snapToGraph(query);
  if (!local)
    return withTimes(
      await osrmRoutes(query.points, query.mode, query.alternatives),
      query,
    );
  const { graph, points } = local;

  if (query.arriveBy) {
    const arrival = Date.parse(query.arriveBy);
    const routes = plan(
      graph,
      query,
      points,
      trafficAt(graph, query.mode, arrival),
    );
    const start = arrival - (routes[0]?.duration ?? 0) * 1000;
    if (Math.abs(start - Date.now()) >= LIVE_WINDOW_MS)
      return withTimes(routes, query);
    return withTimes(
      plan(graph, query, points, trafficAt(graph, query.mode, start)),
      query,
    );
  }

  const departure = query.departAt ? Date.parse(query.departAt) : Date.now();
  return withTimes(
    plan(graph, query, points, trafficAt(graph, query.mode, departure)),
    query,
  );
}
