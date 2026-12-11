import type { Fix } from "./progress";
import type { PreparedRoute } from "./route";
import { pointAlong } from "./geo";

/**
 * Fixes along the route, one per `stepMs`, at each step's own speed times `speedUp`.
 * `speedUp` may be a function, so a running drive can change pace.
 * The web app uses it to demo navigation; tests use it to drive the tracker.
 */
export function* simulateDrive(
  route: PreparedRoute,
  {
    stepMs = 1000,
    speedUp = 1,
    start = 0,
  }: {
    stepMs?: number;
    speedUp?: number | (() => number);
    start?: number;
  } = {},
): Generator<Fix> {
  const total = route.cumulative[route.cumulative.length - 1] ?? 0;
  let along = 0;
  let time = start;
  while (true) {
    let step = route.maneuverAlong.findIndex((m, i) => i > 0 && m > along) - 1;
    if (step < 0) step = route.maneuvers.length - 1;
    const maneuver = route.maneuvers[Math.max(0, step)];
    const speed =
      maneuver && maneuver.duration > 0
        ? maneuver.distance / maneuver.duration
        : 12;
    const { point, heading } = pointAlong(
      route.coordinates,
      route.cumulative,
      along,
    );
    yield { position: point, heading, speed, accuracy: 5, time };
    if (along >= total) return;
    const factor = typeof speedUp === "function" ? speedUp() : speedUp;
    along = Math.min(total, along + speed * factor * (stepMs / 1000));
    time += stepMs;
  }
}
