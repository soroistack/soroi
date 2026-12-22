import type { Lang } from "@soroi/map-nav";
import { useSyncExternalStore } from "react";
import Constants from "expo-constants";
import Storage from "expo-sqlite/kv-store";

// The app's few settings, kept on the phone.
export type Settings = {
  server: string;
  lang: Lang;
  voice: boolean;
  // Sends the positions of a drive without a name, so the map knows where traffic is slow.
  shareSpeed: boolean;
};

export const DEFAULT_SERVER =
  (Constants.expoConfig?.extra?.mapServer as string | undefined) ??
  "https://map.soroi.dev";
const KEY = "settings";

function read(): Settings {
  const defaults: Settings = {
    server: DEFAULT_SERVER,
    // Estonian on a phone set to Estonian, English on every other phone.
    lang: Intl.DateTimeFormat().resolvedOptions().locale.startsWith("et")
      ? "et"
      : "en",
    voice: true,
    shareSpeed: false,
  };
  try {
    return {
      ...defaults,
      ...(JSON.parse(Storage.getItemSync(KEY) ?? "{}") as Partial<Settings>),
    };
  } catch {
    return defaults;
  }
}

let current = read();
const listeners = new Set<() => void>();

export function getSettings() {
  return current;
}

export function updateSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch };
  Storage.setItemSync(KEY, JSON.stringify(current));
  for (const listener of listeners) listener();
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
}
