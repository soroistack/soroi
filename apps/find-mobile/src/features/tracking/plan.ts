import type { Fix } from "~/features/api/types";
import { distance } from "@soroi/map-nav";

// The battery rules, as plain functions so tests can pin them down.

export type Activity =
  | "still"
  | "walking"
  | "running"
  | "cycling"
  | "automotive";

export const MIN_FENCE_M = 150;
export const MAX_FENCE_M = 2000;

// About 90 seconds of travel: a walker wakes the phone every 150 m, a car every 1.5 km.
const FENCE_SECONDS = 90;

const ACTIVITY_FENCE_M: Record<Activity, number> = {
  still: MIN_FENCE_M,
  walking: MIN_FENCE_M,
  running: 250,
  cycling: 400,
  automotive: 1500,
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const at = (fix: Fix): [number, number] => [fix.lng, fix.lat];

/**
 * The radius of the next geofence (iOS). It grows with speed, so a drive wakes the phone
 * rarely and a walk often enough. A rough fix gets a wider fence, so its own error cannot trip it.
 */
export function fenceRadius(
  previous: Fix | null,
  next: Fix,
  activity: Activity | null = null,
): number {
  let radius = MIN_FENCE_M;
  if (activity) radius = ACTIVITY_FENCE_M[activity];
  else if (previous && next.time > previous.time) {
    const speed =
      distance(at(previous), at(next)) / ((next.time - previous.time) / 1000);
    radius = speed * FENCE_SECONDS;
  }
  return Math.round(
    clamp(Math.max(radius, next.accuracy * 1.5), MIN_FENCE_M, MAX_FENCE_M),
  );
}

// A phone that has not moved still says so now and then, so viewers can tell it is alive.
const HEARTBEAT_MS = 30 * 60_000;

/** Sends a fix only after a real move: further than its own error, and at least 50 m. */
export function worthSending(last: Fix | null, next: Fix): boolean {
  if (!last) return true;
  if (next.time - last.time >= HEARTBEAT_MS) return true;
  return (
    distance(at(last), at(next)) > Math.max(50, next.accuracy, last.accuracy)
  );
}

const MAX_QUEUE = 100;

/** Fixes that did not reach the server wait here and go with the next upload, oldest dropped first. */
export function mergeQueue(queue: Fix[], add: Fix[]): Fix[] {
  return [...queue, ...add]
    .sort((a, b) => a.time - b.time)
    .filter((fix, i, all) => i === 0 || fix.time !== all[i - 1]!.time)
    .slice(-MAX_QUEUE);
}

/**
 * The push that asks for a fresh fix. Expo delivers `data` as a JSON string on Android
 * (`dataString` or `body`) and as an object under `body` on iOS.
 */
export function isFixRequest(payload: unknown): boolean {
  const read = (value: unknown): unknown => {
    if (typeof value !== "string") return value;
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return null;
    }
  };
  const data = (payload as { data?: Record<string, unknown> } | null)?.data;
  if (!data) return false;
  return [data, read(data.dataString), read(data.body)].some(
    (candidate) =>
      typeof candidate === "object" &&
      candidate !== null &&
      (candidate as { type?: unknown }).type === "fix",
  );
}
