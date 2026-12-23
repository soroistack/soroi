import type { LngLat } from "./geo";
import type { Maneuver, PreparedRoute } from "./route";
import type { Lang } from "./text";
import { bearing, bearingDelta, pointAlong } from "./geo";
import { nearestOnLine, speedLimitAt } from "./route";
import { cameraText, spokenText } from "./text";

export type Fix = {
  position: LngLat;
  // Metres per second, when the device knows it.
  speed?: number | null;
  heading?: number | null;
  accuracy?: number | null;
  time: number;
};

export type Tracker = {
  route: PreparedRoute;
  lang: Lang;
  along: number;
  started: boolean;
  offRouteSince: number | null;
  spoken: Set<string>;
  lastFix: Fix | null;
};

export type NavUpdate = {
  snapped: LngLat;
  heading: number;
  along: number;
  offRoute: boolean;
  // True once the driver has been off the route long enough to ask for a new one.
  reroute: boolean;
  arrived: boolean;
  next: Maneuver | null;
  // The maneuver after `next`, for a "then" hint when the two are close.
  after: Maneuver | null;
  distanceToNext: number;
  remainingDistance: number;
  remainingDuration: number;
  speedLimit: number | null;
  camera: { distance: number; kmh: number | null } | null;
  // A sentence to speak now, or null.
  prompt: string | null;
};

const OFF_ROUTE_METRES = 35;
const REROUTE_AFTER_MS = 4000;
const ARRIVE_METRES = 25;
const CAMERA_WARN_METRES = 600;
// The search window ahead of the last known position. Keeps a parallel road behind
// or a later part of a looping route from catching the snap.
const LOOK_BEHIND_METRES = 60;
const LOOK_AHEAD_METRES = 1500;

export function createTracker(route: PreparedRoute, lang: Lang): Tracker {
  return {
    route,
    lang,
    along: 0,
    started: false,
    offRouteSince: null,
    spoken: new Set(),
    lastFix: null,
  };
}

function segmentWindow(route: PreparedRoute, along: number, first: boolean) {
  if (first) return { from: 0, to: route.coordinates.length - 1 };
  const { cumulative } = route;
  let from = 0;
  while (
    from < cumulative.length - 1 &&
    cumulative[from + 1]! < along - LOOK_BEHIND_METRES
  )
    from++;
  let to = from;
  while (
    to < cumulative.length - 1 &&
    cumulative[to]! < along + LOOK_AHEAD_METRES
  )
    to++;
  return { from, to };
}

/** Voice thresholds in metres before a maneuver, scaled by speed. */
export function promptDistances(speed: number) {
  const far = Math.min(
    2000,
    Math.max(400, Math.round((speed * 45) / 100) * 100),
  );
  const near = Math.max(150, Math.round((speed * 12) / 50) * 50);
  const now = Math.max(30, speed * 3);
  return { far, near, now };
}

function pickPrompt(
  tracker: Tracker,
  index: number,
  maneuver: Maneuver,
  distanceToNext: number,
  speed: number,
  stepLength: number,
): string | null {
  const { far, near, now } = promptDistances(speed);
  const say = (stage: string, metres: number | null) => {
    const key = `${index}:${stage}`;
    if (tracker.spoken.has(key)) return null;
    // Later stages mark earlier ones as done, so a missed far prompt never plays late.
    for (const s of ["far", "near", "now"]) {
      tracker.spoken.add(`${index}:${s}`);
      if (s === stage) break;
    }
    return spokenText(maneuver, metres, tracker.lang);
  };
  if (maneuver.type === "arrive") {
    return distanceToNext <= near
      ? say("near", distanceToNext > now ? distanceToNext : null)
      : null;
  }
  if (distanceToNext <= now) return say("now", null);
  if (distanceToNext <= near) return say("near", distanceToNext);
  if (distanceToNext <= far && stepLength > far + 100)
    return say("far", distanceToNext);
  return null;
}

export function updateTracker(tracker: Tracker, fix: Fix): NavUpdate {
  const { route } = tracker;
  const first = tracker.lastFix === null;
  const window = segmentWindow(route, tracker.along, first);
  const hit =
    nearestOnLine(
      route.coordinates,
      route.cumulative,
      fix.position,
      window.from,
      window.to + 1,
    ) ?? nearestOnLine(route.coordinates, route.cumulative, fix.position)!;

  const tolerance = Math.max(OFF_ROUTE_METRES, (fix.accuracy ?? 0) * 1.5);
  // A heading against the route also counts as off route, once the car moves.
  const routeHeading = bearing(
    route.coordinates[hit.index]!,
    route.coordinates[hit.index + 1] ?? route.coordinates[hit.index]!,
  );
  const wrongWay =
    fix.heading != null &&
    (fix.speed ?? 0) > 3 &&
    bearingDelta(fix.heading, routeHeading) > 120;
  const offRoute = hit.distance > tolerance || wrongWay;
  if (offRoute) tracker.offRouteSince ??= fix.time;
  else tracker.offRouteSince = null;
  const reroute =
    tracker.offRouteSince !== null &&
    fix.time - tracker.offRouteSince >= REROUTE_AFTER_MS;

  // Progress never goes back while on the route: GPS jitter would replay prompts.
  if (!offRoute) tracker.along = Math.max(tracker.along, hit.along);
  tracker.lastFix = fix;

  const total = route.cumulative[route.cumulative.length - 1] ?? 0;
  const along = tracker.along;
  const remainingDistance = Math.max(0, total - along);
  const arrived = remainingDistance <= ARRIVE_METRES;

  let nextIndex = route.maneuverAlong.findIndex(
    (m, i) => i > 0 && m > along + 1,
  );
  if (nextIndex === -1) nextIndex = route.maneuvers.length - 1;
  const next = route.maneuvers[nextIndex] ?? null;
  const thenManeuver = route.maneuvers[nextIndex + 1] ?? null;
  const distanceToNext = Math.max(
    0,
    (route.maneuverAlong[nextIndex] ?? total) - along,
  );

  // Time left: the rest of the current step at its own pace, plus every later step.
  const current = route.maneuvers[nextIndex - 1];
  const currentStart = route.maneuverAlong[nextIndex - 1] ?? 0;
  const currentLength =
    (route.maneuverAlong[nextIndex] ?? total) - currentStart;
  let remainingDuration =
    current && currentLength > 0
      ? current.duration * (distanceToNext / currentLength)
      : 0;
  for (let i = nextIndex; i < route.maneuvers.length; i++) {
    remainingDuration += route.maneuvers[i]!.duration;
  }

  const snapped = pointAlong(route.coordinates, route.cumulative, along);
  const speed = fix.speed ?? 14;

  let prompt: string | null = null;
  if (!tracker.started) {
    tracker.started = true;
    const firstStep = route.maneuvers[0];
    if (firstStep) prompt = spokenText(firstStep, null, tracker.lang);
  } else if (!offRoute && next) {
    prompt = pickPrompt(
      tracker,
      nextIndex,
      next,
      distanceToNext,
      speed,
      current?.distance ?? Infinity,
    );
  }

  const camera = route.cameraAlong.find((c) => c.along > along);
  const cameraDistance = camera ? camera.along - along : Infinity;
  const cameraNear =
    camera && cameraDistance <= CAMERA_WARN_METRES ? camera : null;
  if (cameraNear && !prompt) {
    const key = `camera:${Math.round(cameraNear.along)}`;
    if (!tracker.spoken.has(key)) {
      tracker.spoken.add(key);
      prompt = cameraText(cameraNear.kmh, tracker.lang);
    }
  }

  return {
    snapped: snapped.point,
    heading: snapped.heading,
    along,
    offRoute,
    reroute,
    arrived,
    next,
    after:
      thenManeuver && next && next.distance < 150 && next.type !== "arrive"
        ? thenManeuver
        : null,
    distanceToNext,
    remainingDistance,
    remainingDuration: arrived ? 0 : remainingDuration,
    speedLimit: speedLimitAt(route, snapped.index),
    camera: cameraNear
      ? { distance: cameraDistance, kmh: cameraNear.kmh }
      : null,
    prompt,
  };
}
