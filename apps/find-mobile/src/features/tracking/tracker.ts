import type { LocationObject } from "expo-location";
import type { Fix, FixSource, SaveResult } from "~/features/api/types";
import type { Activity } from "~/features/tracking/plan";
import { getBatteryLevelAsync } from "expo-battery";
import {
  Accuracy,
  getBackgroundPermissionsAsync,
  getCurrentPositionAsync,
  getLastKnownPositionAsync,
  getMotionActivityAsync,
  getMotionActivityPermissionsAsync,
  hasStartedGeofencingAsync,
  hasStartedLocationUpdatesAsync,
  MotionActivityConfidence,
  requestBackgroundPermissionsAsync,
  requestForegroundPermissionsAsync,
  requestMotionActivityPermissionsAsync,
  startGeofencingAsync,
  startLocationUpdatesAsync,
  stopGeofencingAsync,
  stopLocationUpdatesAsync,
} from "expo-location";
import { Platform } from "react-native";
import { call, isApiError } from "~/features/api/client";
import {
  fenceRadius,
  mergeQueue,
  worthSending,
} from "~/features/tracking/plan";
import { registerPush, unregisterPush } from "~/features/tracking/push";
import {
  clearTracking,
  count,
  isSharing,
  lastSent,
  queued,
  setLastSent,
  setQueued,
  setSharing,
} from "~/features/tracking/state";
import { FENCE_TASK, MOVE_TASK } from "~/features/tracking/task-names";

// How the phone follows its owner with little battery. Nothing polls on a timer.
//
// iOS: one geofence around the last fix. iOS watches it with cell and Wi-Fi changes at almost no
// cost, and wakes the app (even a closed one) when the phone leaves it. The app then takes one
// Wi-Fi fix, sends it and puts a new fence around it. A still phone does nothing at all.
// (expo-location's background updates run the GPS all the time on iOS, so they are not used.)
//
// Android: a closed app does not wake for a geofence, so a foreground service keeps a
// balanced-power request (Wi-Fi and cell, no GPS) with a distance filter. Fixes come in batches.
//
// Both: GPS runs only when a viewer opens the map and a push asks for one fresh fix.

const ANDROID_UPDATES = {
  accuracy: Accuracy.Balanced,
  // The fused provider looks at most every 5 minutes and reports only after 100 m.
  timeInterval: 5 * 60_000,
  distanceInterval: 100,
  // In the background the app wakes for a batch after 15 minutes and 300 m of travel.
  deferredUpdatesInterval: 15 * 60_000,
  deferredUpdatesDistance: 300,
  foregroundService: {
    notificationTitle: "Sharing your location",
    notificationBody: "Soroi Find sends your location when you move.",
    notificationColor: "#286983",
    killServiceOnDestroy: false,
  },
};

// A precise fix for a viewer who waits. GPS may need a while outdoors and never comes indoors.
const PRECISE_TIMEOUT_MS = 20_000;

// iOS reports fractions of a millisecond. The server takes whole ones.
const toFix = (location: LocationObject): Fix => ({
  lng: location.coords.longitude,
  lat: location.coords.latitude,
  accuracy: location.coords.accuracy ?? 100,
  time: Math.round(location.timestamp),
});

async function balancedFix() {
  count("fixes");
  // On iOS a failed fix would end the fence chain, so an old one is better than none.
  const location = await getCurrentPositionAsync({
    accuracy: Accuracy.Balanced,
  }).catch(() => getLastKnownPositionAsync());
  if (!location) throw new Error("The phone does not know where it is.");
  return toFix(location);
}

async function preciseFix() {
  count("preciseFixes");
  const timeout = new Promise<null>((resolve) =>
    setTimeout(() => resolve(null), PRECISE_TIMEOUT_MS),
  );
  const precise = await Promise.race([
    getCurrentPositionAsync({ accuracy: Accuracy.High }),
    timeout,
  ]).catch(() => null);
  if (precise) return toFix(precise);
  const last = await getLastKnownPositionAsync({ maxAge: 5 * 60_000 });
  return last ? toFix(last) : balancedFix();
}

async function battery() {
  const level = await getBatteryLevelAsync().catch(() => -1);
  return level < 0 ? null : Math.round(level * 100);
}

/** Motion and Fitness picks the next fence size. Without the permission the speed does. */
async function activity(): Promise<Activity | null> {
  const permission = await getMotionActivityPermissionsAsync().catch(
    () => null,
  );
  if (!permission?.granted) return null;
  const reading = await getMotionActivityAsync({ timeout: 3000 }).catch(
    () => null,
  );
  if (!reading) return null;
  const { activities } = reading;
  const sure = (state: { detected: boolean; confidence: number }) =>
    state.detected && state.confidence >= MotionActivityConfidence.Medium;
  if (sure(activities.automotive)) return "automotive";
  if (sure(activities.cycling)) return "cycling";
  if (sure(activities.running)) return "running";
  if (sure(activities.walking)) return "walking";
  if (sure(activities.stationary)) return "still";
  return null;
}

/** Sends the fixes with any that waited for a network. Without a network they wait again. */
async function send(fixes: Fix[], source: FixSource) {
  const all = mergeQueue(queued(), fixes);
  try {
    const { paused, kept } = await call<SaveResult>("POST", "fixes", {
      fixes: all,
      source,
      battery: await battery(),
    });
    count("uploads");
    setQueued([]);
    const newest = all[all.length - 1];
    if (kept && newest) setLastSent(newest);
    // Turned off from another phone, or signed out there.
    if (paused) await stopLocal();
  } catch (error) {
    count("failedUploads");
    if (isApiError(error, "unauthorized")) await stopLocal();
    else setQueued(isApiError(error, "refused") || !isSharing() ? [] : all);
  }
}

async function fenceAround(fix: Fix, radius: number) {
  await startGeofencingAsync(FENCE_TASK, [
    {
      identifier: "here",
      latitude: fix.lat,
      longitude: fix.lng,
      radius,
      notifyOnEnter: false,
      notifyOnExit: true,
    },
  ]);
}

async function ensureWatching(fix: Fix) {
  if (Platform.OS === "ios") await fenceAround(fix, fenceRadius(null, fix));
  else if (!(await hasStartedLocationUpdatesAsync(MOVE_TASK)))
    await startLocationUpdatesAsync(MOVE_TASK, ANDROID_UPDATES);
}

async function stopWatching() {
  if (await hasStartedGeofencingAsync(FENCE_TASK).catch(() => false))
    await stopGeofencingAsync(FENCE_TASK);
  if (await hasStartedLocationUpdatesAsync(MOVE_TASK).catch(() => false))
    await stopLocationUpdatesAsync(MOVE_TASK);
}

export type StartResult = "on" | "no-location" | "no-background";

/** Asks for the permissions, tells the server, sends a first fix and starts watching. */
export async function startSharing(): Promise<StartResult> {
  const foreground = await requestForegroundPermissionsAsync();
  if (!foreground.granted) return "no-location";
  const background = await requestBackgroundPermissionsAsync();
  if (!background.granted) return "no-background";
  // Optional: without it, fences size by speed.
  await requestMotionActivityPermissionsAsync().catch(() => null);
  await call("POST", "pause", { paused: false });
  setSharing(true);
  await registerPush();
  const fix = await balancedFix();
  await ensureWatching(fix);
  await send([fix], "open");
  return "on";
}

/** Stops all location work. The server drops the stored location at once. */
export async function stopSharing() {
  await stopLocal();
  await call("POST", "pause", { paused: true });
}

/** No more location work, and no fixes left on the phone for the next upload or the next account. */
export async function stopLocal() {
  setSharing(false);
  setQueued([]);
  await stopWatching().catch(() => null);
}

/** Turns everything off on sign-out, before the token is gone. Throws when the server did not hear it. */
export async function forgetTracking() {
  await stopLocal();
  await call("POST", "forget");
  await unregisterPush().catch(() => null);
  clearTracking();
}

/** iOS: the phone left the fence. One Wi-Fi fix, then a new fence around it. */
export async function onFenceExit() {
  if (!isSharing()) return stopWatching();
  count("wakes");
  const previous = lastSent();
  const fix = await balancedFix();
  const motion = await activity();
  if (!isSharing()) return;
  // The fence first: iOS may stop the app while a slow upload runs, and the chain would end.
  await fenceAround(fix, fenceRadius(previous, fix, motion));
  await send([fix], "move");
}

/** Android: a batch from the fused provider. Small moves inside the fix error stay on the phone. */
export async function onMoves(locations: LocationObject[]) {
  if (!isSharing()) return stopWatching();
  count("wakes");
  const fixes = locations.map(toFix);
  const newest = fixes[fixes.length - 1];
  if (!newest) return;
  if (!worthSending(lastSent(), newest)) {
    count("skipped");
    return;
  }
  await send(fixes, "move");
}

/** A viewer opened the map and the fix on the server was old. */
export async function onPing() {
  if (!isSharing()) {
    // The server does not ask a paused phone, so it missed the "off". Tell it again.
    await call("POST", "pause", { paused: true });
    return;
  }
  count("pings");
  const fix = await preciseFix();
  if (!isSharing()) return;
  if (Platform.OS === "ios") await fenceAround(fix, fenceRadius(null, fix));
  await send([fix], "ping");
}

/** The owner opened the app. A cheap fix, and the watch starts again if the phone dropped it. */
export async function onOpen() {
  if (!isSharing()) return;
  const permission = await getBackgroundPermissionsAsync();
  if (!permission.granted) return;
  const fix = await balancedFix();
  if (!isSharing()) return;
  await ensureWatching(fix);
  if (worthSending(lastSent(), fix) || queued().length)
    await send([fix], "open");
}
