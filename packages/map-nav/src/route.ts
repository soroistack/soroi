import type { LngLat } from "./geo";
import { cumulativeDistances, projectOnSegment } from "./geo";

export type TravelMode = "car" | "bike" | "foot";

export type ManeuverType =
  | "depart"
  | "continue"
  | "slight-left"
  | "left"
  | "sharp-left"
  | "slight-right"
  | "right"
  | "sharp-right"
  | "keep-left"
  | "keep-right"
  | "uturn"
  | "roundabout"
  | "arrive";

export type Maneuver = {
  type: ManeuverType;
  // The street the maneuver leads onto. Empty when the road has no name.
  street: string;
  // Roundabout exit, counted from 1.
  exit?: number;
  // Index into `coordinates` where the maneuver happens.
  at: number;
  // Length and time of the step that starts with this maneuver.
  distance: number;
  duration: number;
};

export type SpeedLimit = { from: number; to: number; kmh: number };

export type RouteCamera = { position: LngLat; kmh: number | null };

/** One route as the server sends it to the web and phone apps. */
export type NavRoute = {
  mode: TravelMode;
  coordinates: LngLat[];
  distance: number;
  // Seconds with today's traffic.
  duration: number;
  // Seconds on empty roads.
  durationFreeFlow: number;
  maneuvers: Maneuver[];
  // Speed limits by coordinate index ranges.
  speedLimits: SpeedLimit[];
  cameras: RouteCamera[];
  // Planned start and end, in ms since 1970. Set when the query asked for a time.
  departure?: number;
  arrival?: number;
};

export type PreparedRoute = NavRoute & {
  cumulative: number[];
  // Metres from the start to each maneuver.
  maneuverAlong: number[];
  // Metres from the start to each camera that lies on the route, sorted.
  cameraAlong: { along: number; kmh: number | null }[];
};

const CAMERA_ON_ROUTE_METRES = 40;

export function prepareRoute(route: NavRoute): PreparedRoute {
  const cumulative = cumulativeDistances(route.coordinates);
  const maneuverAlong = route.maneuvers.map((m) => cumulative[m.at] ?? 0);
  const cameraAlong = route.cameras
    .flatMap((camera) => {
      const hit = nearestOnLine(route.coordinates, cumulative, camera.position);
      return hit && hit.distance <= CAMERA_ON_ROUTE_METRES
        ? [{ along: hit.along, kmh: camera.kmh }]
        : [];
    })
    .sort((a, b) => a.along - b.along);
  return { ...route, cumulative, maneuverAlong, cameraAlong };
}

/** The closest point of the line to p, searched over the segments from `from` to `to`. */
export function nearestOnLine(
  line: LngLat[],
  cumulative: number[],
  p: LngLat,
  from = 0,
  to = line.length - 1,
) {
  let best: {
    along: number;
    distance: number;
    index: number;
    point: LngLat;
  } | null = null;
  for (let i = Math.max(0, from); i < Math.min(to, line.length - 1); i++) {
    const a = line[i]!;
    const b = line[i + 1]!;
    const hit = projectOnSegment(p, a, b);
    if (!best || hit.distance < best.distance) {
      const start = cumulative[i] ?? 0;
      const length = (cumulative[i + 1] ?? start) - start;
      best = {
        along: start + length * hit.t,
        distance: hit.distance,
        index: i,
        point: hit.point,
      };
    }
  }
  return best;
}

export function speedLimitAt(route: NavRoute, index: number): number | null {
  const range = route.speedLimits.find((s) => index >= s.from && index < s.to);
  return range?.kmh ?? null;
}
