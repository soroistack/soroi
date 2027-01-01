import type { MapLayers } from "@soroi/map-nav";
import { useSyncExternalStore } from "react";

const KEY = "map-layers";
const DEFAULTS: MapLayers = { traffic: true, buses: true };

function read(): MapLayers {
  if (typeof window === "undefined") return DEFAULTS;
  return {
    ...DEFAULTS,
    ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<MapLayers>),
  };
}

let current = read();
const listeners = new Set<() => void>();

export function updateLayers(patch: Partial<MapLayers>) {
  current = { ...current, ...patch };
  localStorage.setItem(KEY, JSON.stringify(current));
  for (const listener of listeners) listener();
}

export function useLayers(): MapLayers {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
    () => DEFAULTS,
  );
}
