import type { Graph } from "~/features/routing/server/graph";
import type { Piece } from "~/features/routing/server/search";
import type { LngLat } from "~/features/traffic/road-event";
import { distance } from "@soroi/map-nav";
import { FLAG_SMALL_CAR, routingGraph } from "~/features/routing/server/graph";
import { walk } from "~/features/routing/server/route";
import { search } from "~/features/routing/server/search";
import { edgesNear } from "~/features/routing/server/snap";

export type TrackFix = { position: LngLat; time: number };

export type MatchedDrive = {
  line: LngLat[];
  distance: number;
  // Seconds a car needs for the matched path on empty roads.
  freeFlowSeconds: number;
};

const GPS_METRES = 40;

function carRoad(graph: Graph, position: LngLat) {
  return edgesNear(
    graph,
    position,
    GPS_METRES,
    (edge) =>
      (graph.carFwd[edge]! > 0 || graph.carBwd[edge]! > 0) &&
      !(graph.flags[edge]! & FLAG_SMALL_CAR),
  )[0];
}

/**
 * Snaps a GPS track to the roads: each fix goes to its nearest car road, and the fastest
 * way joins them. A path much longer than the track means a bad snap, so it is dropped.
 */
export function matchOnGraph(
  graph: Graph,
  fixes: TrackFix[],
): MatchedDrive | null {
  const snaps = fixes.flatMap((fix) => carRoad(graph, fix.position) ?? []);
  if (snaps.length < 2) return null;
  const legs: Piece[][] = [];
  for (let i = 1; i < snaps.length; i++) {
    const leg = search(graph, snaps[i - 1]!, snaps[i]!, { mode: "car" });
    if (!leg) return null;
    legs.push(leg.pieces);
  }
  const { coordinates, steps } = walk(graph, legs, "car");
  const length = steps.reduce((total, step) => total + step.distance, 0);
  let track = 0;
  for (let i = 1; i < fixes.length; i++)
    track += distance(fixes[i - 1]!.position, fixes[i]!.position);
  if (coordinates.length < 2 || length < 20 || length > track * 1.6 + 100)
    return null;
  return {
    line: coordinates,
    distance: length,
    freeFlowSeconds: steps.reduce((total, step) => total + step.freeFlow, 0),
  };
}

export async function matchTrack(
  fixes: TrackFix[],
): Promise<MatchedDrive | null> {
  return matchOnGraph(routingGraph(), fixes);
}
