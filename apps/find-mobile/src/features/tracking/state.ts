import type { Fix } from "~/features/api/types";
import { useSyncExternalStore } from "react";
import { Storage } from "expo-sqlite/kv-store";

// What the background tasks need between wake-ups. The sync API works in a headless task.

const KEYS = {
  sharing: "find:sharing",
  lastSent: "find:last-sent",
  queue: "find:queue",
  push: "find:push",
  log: "find:log",
};

function read<T>(key: string, fallback: T): T {
  const raw = Storage.getItemSync(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const write = (key: string, value: unknown) =>
  Storage.setItemSync(key, JSON.stringify(value));

/** The person's choice. Tasks that wake up after "off" do nothing. */
export const isSharing = () => read(KEYS.sharing, false);

const sharingListeners = new Set<() => void>();

export function setSharing(on: boolean) {
  write(KEYS.sharing, on);
  for (const listener of sharingListeners) listener();
}

export function useSharingOn() {
  return useSyncExternalStore((listener) => {
    sharingListeners.add(listener);
    return () => void sharingListeners.delete(listener);
  }, isSharing);
}

export const lastSent = () => read<Fix | null>(KEYS.lastSent, null);
export const setLastSent = (fix: Fix) => write(KEYS.lastSent, fix);

export const queued = () => read<Fix[]>(KEYS.queue, []);
export const setQueued = (fixes: Fix[]) => write(KEYS.queue, fixes);

// "on": a viewer can ask this phone for a fresh fix. "no-project": the build has no EAS project id.
export type PushState = "on" | "off" | "no-project" | "failed";
export const pushState = () => read<PushState>(KEYS.push, "off");
export const setPushState = (state: PushState) => write(KEYS.push, state);

// Counts per day, to compare with the phone's battery statistics.
export type DayLog = {
  wakes: number;
  fixes: number;
  preciseFixes: number;
  uploads: number;
  failedUploads: number;
  skipped: number;
  pings: number;
};

export type LogKey = keyof DayLog;

const EMPTY_DAY: DayLog = {
  wakes: 0,
  fixes: 0,
  preciseFixes: 0,
  uploads: 0,
  failedUploads: 0,
  skipped: 0,
  pings: 0,
};

const KEEP_DAYS = 14;

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function count(key: LogKey) {
  const log = read<Record<string, DayLog>>(KEYS.log, {});
  const day = today();
  const entry = { ...EMPTY_DAY, ...log[day] };
  entry[key] += 1;
  log[day] = entry;
  const days = Object.keys(log).sort().slice(-KEEP_DAYS);
  write(KEYS.log, Object.fromEntries(days.map((d) => [d, log[d]])));
}

/** Newest day first. */
export function dayLogs(): [string, DayLog][] {
  const log = read<Record<string, DayLog>>(KEYS.log, {});
  return Object.entries(log)
    .map(([day, entry]): [string, DayLog] => [day, { ...EMPTY_DAY, ...entry }])
    .sort(([a], [b]) => b.localeCompare(a));
}

export function clearTracking() {
  for (const key of [KEYS.lastSent, KEYS.queue, KEYS.push])
    Storage.removeItemSync(key);
  setSharing(false);
}
