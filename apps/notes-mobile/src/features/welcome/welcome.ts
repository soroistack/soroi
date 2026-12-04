import { useSyncExternalStore } from "react";
import { getSetting, setSetting } from "~/features/store/db";

// The first launch asks once: connect to Soroi, or keep pages on this phone only.

const KEY = "welcomed";
const listeners = new Set<() => void>();
let welcomed = getSetting(KEY) === "1";

export function useWelcomed() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => welcomed,
  );
}

export function finishWelcome() {
  setSetting(KEY, "1");
  welcomed = true;
  for (const listener of listeners) listener();
}
