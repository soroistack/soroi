import type { Place } from "~/features/api/api";
import { useSyncExternalStore } from "react";
import Storage from "expo-sqlite/kv-store";

// Home and work, kept on the phone. The server sees one only as the end of a route to it.
export type SavedKind = "home" | "work";
type SavedPlaces = Partial<Record<SavedKind, Place>>;

export const SAVED_LABELS: Record<SavedKind, string> = {
  home: "Home",
  work: "Work",
};

const KEY = "saved-places";

function read(): SavedPlaces {
  try {
    return JSON.parse(Storage.getItemSync(KEY) ?? "{}") as SavedPlaces;
  } catch {
    return {};
  }
}

let current = read();
const listeners = new Set<() => void>();

function write(next: SavedPlaces) {
  current = next;
  Storage.setItemSync(KEY, JSON.stringify(current));
  for (const listener of listeners) listener();
}

export function savePlace(kind: SavedKind, place: Place) {
  write({ ...current, [kind]: place });
}

export function forgetPlace(kind: SavedKind) {
  const { [kind]: _, ...rest } = current;
  write(rest);
}

export function useSavedPlaces(): SavedPlaces {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
}
