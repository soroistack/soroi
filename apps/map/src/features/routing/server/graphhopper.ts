import type {
  LngLat,
  Maneuver,
  ManeuverType,
  NavRoute,
  RouteCamera,
  SpeedLimit,
  TravelMode,
} from "@soroi/map-nav";
import type { RoadEvent } from "~/features/traffic/road-event";
import type { TrafficModel } from "~/features/traffic/server/traffic-model";
import { cumulativeDistances } from "@soroi/map-nav";
import { env } from "~/platform/env";

type Detail = [from: number, to: number, value: number | string | null];

export type GhPath = {
  distance: number;
  time: number;
  points: { coordinates: LngLat[] };
  instructions: {
    distance: number;
    time: number;
    sign: number;
    interval: [number, number];
    street_name?: string;
    exit_number?: number;
  }[];
  details?: { max_speed?: Detail[]; average_speed?: Detail[]; time?: Detail[] };
};

// GraphHopper's turn signs.
const SIGNS: Record<number, ManeuverType> = {
  [-98]: "uturn",
  [-8]: "uturn",
  [-7]: "keep-left",
  [-3]: "sharp-left",
  [-2]: "left",
  [-1]: "slight-left",
  0: "continue",
  1: "slight-right",
  2: "right",
  3: "sharp-right",
  4: "arrive",
  5: "continue",
  6: "roundabout",
  7: "keep-right",
  8: "uturn",
};

// Thrown when the routing server is down, so the API can answer 503 instead of 400.
export function routingUnavailable() {
  return Object.assign(new Error("The routing server does not answer."), {
    unavailable: true,
  });
}

export function isRoutingUnavailable(error: unknown) {
  return error instanceof Error && "unavailable" in error;
}

export function toManeuvers(path: GhPath): Maneuver[] {
  return path.instructions.map((step, index) => ({
    type: index === 0 ? "depart" : (SIGNS[step.sign] ?? "continue"),
    street: step.street_name ?? "",
    ...(step.exit_number ? { exit: step.exit_number } : {}),
    at: step.interval[0],
    distance: step.distance,
    duration: step.time / 1000,
  }));
}

export function toSpeedLimits(path: GhPath): SpeedLimit[] {
  return (path.details?.max_speed ?? []).flatMap(([from, to, value]) =>
    typeof value === "number" && Number.isFinite(value) && value > 0
      ? [{ from, to, kmh: Math.round(value) }]
      : [],
  );
}

/**
 * Seconds the path takes on empty roads. GraphHopper's per-edge `time` holds the traffic
 * model; `average_speed` is the road's own speed. Their difference is the traffic delay.
 */
export function freeFlowSeconds(path: GhPath): number {
  const times = path.details?.time;
  const speeds = path.details?.average_speed;
  if (!times?.length || !speeds?.length) return path.time / 1000;
  const cumulative = cumulativeDistances(path.points.coordinates);
  let delay = 0;
  for (const [from, to, ms] of times) {
    if (typeof ms !== "number") continue;
    const speed = speeds.find(([a, b]) => a <= from && b >= to)?.[2];
    if (typeof speed !== "number" || speed <= 0) continue;
    const metres = (cumulative[to] ?? 0) - (cumulative[from] ?? 0);
    const free = (metres / (speed / 3.6)) * 1000;
    delay += Math.max(0, ms - free);
  }
  return Math.max(0, (path.time - delay) / 1000);
}

function camerasNear(path: GhPath, cameras: RoadEvent[]): RouteCamera[] {
  const coords = path.points.coordinates;
  const lngs = coords.map((c) => c[0]);
  const lats = coords.map((c) => c[1]);
  const pad = 0.002;
  const [minLng, maxLng, minLat, maxLat] = [
    Math.min(...lngs) - pad,
    Math.max(...lngs) + pad,
    Math.min(...lats) - pad,
    Math.max(...lats) + pad,
  ];
  return cameras
    .filter(
      ({ position: [lng, lat] }) =>
        lng >= minLng && lng <= maxLng && lat >= minLat && lat <= maxLat,
    )
    .map((camera) => ({ position: camera.position, kmh: camera.kmh }));
}

export function toNavRoute(
  path: GhPath,
  mode: TravelMode,
  cameras: RoadEvent[],
): NavRoute {
  return {
    mode,
    coordinates: path.points.coordinates,
    distance: path.distance,
    duration: path.time / 1000,
    durationFreeFlow: mode === "car" ? freeFlowSeconds(path) : path.time / 1000,
    maneuvers: toManeuvers(path),
    speedLimits: toSpeedLimits(path),
    cameras: mode === "car" ? camerasNear(path, cameras) : [],
  };
}

export type RouteQuery = {
  points: LngLat[];
  mode: TravelMode;
  // The driver's heading at the first point, for a new route while driving.
  heading?: number;
  alternatives: boolean;
};

export async function fetchRoutes(
  query: RouteQuery,
  traffic: TrafficModel | null,
): Promise<GhPath[]> {
  const body: Record<string, unknown> = {
    profile: query.mode,
    points: query.points,
    points_encoded: false,
    instructions: true,
    locale: "en",
    details: ["max_speed", "average_speed", "time"],
  };
  if (query.alternatives && query.points.length === 2) {
    body.algorithm = "alternative_route";
    body["alternative_route.max_paths"] = 3;
  }
  if (query.heading !== undefined) {
    body.headings = [
      query.heading,
      ...query.points.slice(1).map(() => Number.NaN),
    ];
    body.heading_penalty = 120;
  }
  if (traffic && query.mode === "car") body.custom_model = traffic;

  let response: Response;
  try {
    response = await fetch(`${env.GRAPHHOPPER_URL}/route`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      // NaN is not JSON. GraphHopper reads null as "no heading here".
      body: JSON.stringify(body, (_, value) =>
        Number.isNaN(value) ? null : value,
      ),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw routingUnavailable();
  }
  const json = (await response.json().catch(() => ({}))) as {
    paths?: GhPath[];
    message?: string;
  };
  if (!response.ok || !json.paths) {
    // GraphHopper answers 400 when a point is far from any road.
    throw new Error(json.message ?? `Routing failed (${response.status}).`);
  }
  return json.paths;
}
