import type { FlowStore } from "~/features/traffic/server/flow";
import type {
  MatchedDrive,
  TrackFix,
} from "~/features/traffic/server/matching";
import { distance } from "@soroi/map-nav";
import { observe } from "~/features/traffic/server/flow";

// Turns GPS tracks of moving vehicles into flow observations. A track is matched in
// windows of about a minute.

const WINDOW_MS = 60_000;
const MIN_FIXES = 4;
const STILL_METRES = 10;
// A bus stop: up to this much standing still is taken out of a window's time.
const STOP_ALLOWANCE_MS = 40_000;
const MIN_MOVED_METRES = 30;

export type TrackSource = {
  kind: "bus" | "probe";
  // How fast this kind moves compared with a car on a free road. Buses stop and start.
  speedFactor: number;
};

export type Window = {
  vehicle: string;
  fixes: TrackFix[];
  source: TrackSource;
};

// Kept on globalThis for the same reason as the traffic state: one copy per process.
const holder = globalThis as typeof globalThis & {
  soroiMapTracks?: Map<string, { fixes: TrackFix[]; source: TrackSource }>;
};
const tracks = (holder.soroiMapTracks ??= new Map());

/** Adds a fix and returns a full window when the vehicle has one. */
export function addFix(
  vehicle: string,
  fix: TrackFix,
  source: TrackSource,
): Window | null {
  const track = tracks.get(vehicle) ?? { fixes: [], source };
  const last = track.fixes.at(-1);
  // A gap means the vehicle was out of sight. Start over.
  if (last && fix.time - last.time > 45_000) track.fixes = [];
  if (last && fix.time <= last.time) return null;
  track.fixes.push(fix);
  tracks.set(vehicle, track);
  const span = fix.time - track.fixes[0]!.time;
  if (track.fixes.length < MIN_FIXES || span < WINDOW_MS) return null;
  const window = { vehicle, fixes: track.fixes, source };
  track.fixes = [fix];
  return window;
}

export function forgetTracksBefore(time: number) {
  for (const [vehicle, track] of tracks) {
    if ((track.fixes.at(-1)?.time ?? 0) < time) tracks.delete(vehicle);
  }
}

/** Seconds the window really moved: the stand-still time minus one stop allowance. */
export function movingSeconds(fixes: TrackFix[]) {
  let still = 0;
  let moved = 0;
  for (let i = 1; i < fixes.length; i++) {
    const step = distance(fixes[i - 1]!.position, fixes[i]!.position);
    moved += step;
    if (step < STILL_METRES) still += fixes[i]!.time - fixes[i - 1]!.time;
  }
  const total = fixes.at(-1)!.time - fixes[0]!.time;
  return {
    seconds: (total - Math.min(still, STOP_ALLOWANCE_MS)) / 1000,
    moved,
  };
}

/** The observed speed of a matched window as a share of the free-flow speed, or null. */
export function windowRatio(
  window: Window,
  drive: MatchedDrive,
): number | null {
  const { seconds, moved } = movingSeconds(window.fixes);
  // Too little movement: a terminal or a parked phone, not traffic.
  if (moved < MIN_MOVED_METRES || seconds <= 0 || drive.freeFlowSeconds <= 0)
    return null;
  const observed = drive.distance / seconds;
  const freeFlow = drive.distance / drive.freeFlowSeconds;
  return observed / (freeFlow * window.source.speedFactor);
}

export function recordWindow(
  store: FlowStore,
  window: Window,
  drive: MatchedDrive,
) {
  const ratio = windowRatio(window, drive);
  if (ratio === null) return;
  observe(store, drive.line, ratio, window.vehicle, window.fixes.at(-1)!.time);
}
