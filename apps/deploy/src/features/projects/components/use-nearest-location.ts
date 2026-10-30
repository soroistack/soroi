import { useState, useSyncExternalStore } from "react";
import {
  DEFAULT_LOCATION,
  nearestLocation,
} from "~/features/projects/projects";

// The time zone never changes during a visit, so there is nothing to subscribe to.
const subscribe = () => () => undefined;

function browserGuess() {
  try {
    return nearestLocation(Intl.DateTimeFormat().resolvedOptions().timeZone);
  } catch {
    return DEFAULT_LOCATION;
  }
}

// The location nearest to the browser's time zone, until the person picks one.
// The server and the hydration pass use the default.
export function useNearestLocation() {
  const guess = useSyncExternalStore(
    subscribe,
    browserGuess,
    () => DEFAULT_LOCATION,
  );
  const [chosen, setChosen] = useState<string | null>(null);
  return [chosen ?? guess, setChosen] as const;
}
