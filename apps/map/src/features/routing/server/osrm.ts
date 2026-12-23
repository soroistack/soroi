import type {
  LngLat,
  Maneuver,
  ManeuverType,
  NavRoute,
  TravelMode,
} from "@soroi/map-nav";
import { routingUnavailable } from "~/features/routing/server/graph";
import { env } from "~/platform/env";

// FOSSGIS runs OSRM on OpenStreetMap for the whole world, free and without a key, one
// server per mode. Used outside the area of our own graph. No traffic data.
const OSRM = "https://routing.openstreetmap.de";
const PROFILE: Record<TravelMode, string> = {
  car: "routed-car/route/v1/driving",
  bike: "routed-bike/route/v1/driving",
  foot: "routed-foot/route/v1/driving",
};

export type OsrmStep = {
  distance: number;
  duration: number;
  name: string;
  ref?: string;
  geometry: { coordinates: LngLat[] };
  maneuver: { type: string; modifier?: string; exit?: number };
};

export type OsrmRoute = {
  distance: number;
  duration: number;
  legs: { steps: OsrmStep[] }[];
};

const TURNS: Record<string, ManeuverType> = {
  uturn: "uturn",
  "sharp right": "sharp-right",
  right: "right",
  "slight right": "slight-right",
  straight: "continue",
  "slight left": "slight-left",
  left: "left",
  "sharp left": "sharp-left",
};

// OSRM step types in our maneuver words. Null drops the step, as our own router has no
// such step: a roundabout exit is part of its entry, and lane hints are not turns.
function maneuverType(step: OsrmStep): ManeuverType | null {
  const { type, modifier = "straight" } = step.maneuver;
  switch (type) {
    case "depart":
    case "arrive":
      return type;
    case "roundabout":
    case "rotary":
    case "roundabout turn":
      return "roundabout";
    case "exit roundabout":
    case "exit rotary":
    case "notification":
    case "use lane":
      return null;
    case "fork":
    case "on ramp":
    case "off ramp":
      if (modifier.includes("left")) return "keep-left";
      if (modifier.includes("right")) return "keep-right";
      return "continue";
    default:
      return TURNS[modifier] ?? "continue";
  }
}

/** An OSRM route in the shape the web map, the phone app and navigation read. */
export function osrmNavRoute(route: OsrmRoute, mode: TravelMode): NavRoute {
  const coordinates: LngLat[] = [];
  const maneuvers: Maneuver[] = [];
  const legs = route.legs;
  legs.forEach((leg, legIndex) => {
    for (const step of leg.steps) {
      const line = step.geometry.coordinates;
      const at = Math.max(0, coordinates.length - 1);
      coordinates.push(...(coordinates.length ? line.slice(1) : line));
      const type = maneuverType(step);
      const first = legIndex === 0;
      const last = legIndex === legs.length - 1;
      if (
        !type ||
        (type === "depart" && !first) ||
        (type === "arrive" && !last)
      ) {
        // The dropped step's length belongs to the step before it.
        const previous = maneuvers.at(-1);
        if (previous) {
          previous.distance += step.distance;
          previous.duration += step.duration;
        }
        continue;
      }
      maneuvers.push({
        type,
        street: step.name || step.ref || "",
        ...(type === "roundabout" && step.maneuver.exit
          ? { exit: step.maneuver.exit }
          : {}),
        at: type === "arrive" ? coordinates.length - 1 : at,
        distance: step.distance,
        duration: step.duration,
      });
    }
  });
  return {
    mode,
    coordinates,
    distance: route.distance,
    duration: route.duration,
    durationFreeFlow: route.duration,
    maneuvers,
    speedLimits: [],
    cameras: [],
  };
}

/** Routes between the points, fastest first. Alternatives only for two points. */
export async function osrmRoutes(
  points: LngLat[],
  mode: TravelMode,
  alternatives: boolean,
): Promise<NavRoute[]> {
  const path = points.map(([lng, lat]) => `${lng},${lat}`).join(";");
  const url = new URL(`${OSRM}/${PROFILE[mode]}/${path}`);
  url.search = new URLSearchParams({
    steps: "true",
    overview: "false",
    geometries: "geojson",
    alternatives: String(alternatives && points.length === 2),
  }).toString();
  const response = await fetch(url, {
    headers: { "user-agent": env.MAP_USER_AGENT },
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  // OSRM answers 400 with a code like "NoRoute" when the points do not connect.
  if (!response || response.status >= 500 || response.status === 429)
    throw routingUnavailable("The open routing service did not answer.");
  const body = (await response.json()) as {
    code: string;
    routes?: OsrmRoute[];
  };
  if (body.code !== "Ok" || !body.routes?.length)
    throw new Error("No route between these places.");
  return body.routes
    .map((route) => osrmNavRoute(route, mode))
    .sort((a, b) => a.duration - b.duration);
}
