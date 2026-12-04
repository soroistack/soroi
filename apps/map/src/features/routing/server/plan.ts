import type { LngLat, NavRoute, TravelMode } from "@soroi/map-nav";
import type { Graph } from "~/features/routing/server/graph";
import type { Piece, Weights } from "~/features/routing/server/search";
import type { Snap } from "~/features/routing/server/snap";
import { routingGraph } from "~/features/routing/server/graph";
import { toNavRoute } from "~/features/routing/server/route";
import { search } from "~/features/routing/server/search";
import { snap } from "~/features/routing/server/snap";
import { flowSegments, roadEvents } from "~/features/traffic/server/state";
import { currentTrafficFactors } from "~/features/traffic/server/traffic-model";

export type RouteQuery = {
  points: LngLat[];
  mode: TravelMode;
  // The driver's heading at the first point, for a new route while driving.
  heading?: number;
  alternatives: boolean;
};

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

/** Routes for the query with today's traffic, fastest first. */
export async function planRoutes(query: RouteQuery): Promise<NavRoute[]> {
  const graph = routingGraph();
  const events = roadEvents();
  const slow =
    query.mode === "car"
      ? currentTrafficFactors(graph, events, flowSegments)
      : undefined;
  const cameras = events.filter((event) => event.kind === "camera");
  const snaps = query.points.map((point) => snap(graph, point, query.mode));
  if (snaps.some((s) => !s))
    throw new Error("One of the points is too far from a road.");
  const points = snaps as Snap[];
  const weights: Weights = { mode: query.mode, slow, heading: query.heading };
  const build = (legs: Piece[][]) =>
    toNavRoute(graph, legs, query.mode, slow, cameras);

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
