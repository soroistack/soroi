import type { Place } from "~/features/api/api";

// The search screen hands the picked place to the map screen through here.
let picked: Place | null = null;
const listeners = new Set<(place: Place) => void>();

export function pickPlace(place: Place) {
  picked = place;
  for (const listener of listeners) listener(place);
}

export function onPlacePicked(listener: (place: Place) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function lastPickedPlace() {
  return picked;
}
