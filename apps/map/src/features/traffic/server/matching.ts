import type { LngLat } from "~/features/traffic/road-event";
import { env } from "~/platform/env";

export type TrackFix = { position: LngLat; time: number };

export type MatchedDrive = {
  line: LngLat[];
  distance: number;
  // Seconds a car needs for the matched path on empty roads.
  freeFlowSeconds: number;
};

function gpx(fixes: TrackFix[]) {
  const points = fixes
    .map(
      (f) =>
        `<trkpt lat="${f.position[1]}" lon="${f.position[0]}"><time>${new Date(f.time).toISOString()}</time></trkpt>`,
    )
    .join("");
  return `<?xml version="1.0"?><gpx version="1.1" creator="soroi-map"><trk><trkseg>${points}</trkseg></trk></gpx>`;
}

/** Snaps a GPS track to the road network with GraphHopper's map matching. */
export async function matchTrack(
  fixes: TrackFix[],
): Promise<MatchedDrive | null> {
  const params = new URLSearchParams({
    profile: "car",
    points_encoded: "false",
    gps_accuracy: "25",
    instructions: "false",
  });
  const response = await fetch(`${env.GRAPHHOPPER_URL}/match?${params}`, {
    method: "POST",
    headers: { "content-type": "application/gpx+xml" },
    body: gpx(fixes),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) return null;
  const body = (await response.json()) as {
    paths?: {
      distance: number;
      time: number;
      points: { coordinates: LngLat[] };
    }[];
  };
  const path = body.paths?.[0];
  if (!path || path.points.coordinates.length < 2 || path.distance < 20)
    return null;
  return {
    line: path.points.coordinates,
    distance: path.distance,
    freeFlowSeconds: path.time / 1000,
  };
}
