import { useSyncExternalStore } from "react";

// denied: the person said no in the phone's question or settings.
// unavailable: this build has no push keys, or it runs in a simulator or Expo Go.
export type PushState = "unknown" | "on" | "denied" | "unavailable";

let state: PushState = "unknown";
const listeners = new Set<() => void>();

export function setPushState(next: PushState) {
  state = next;
  for (const listener of listeners) listener();
}

export function usePushState() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => state,
  );
}
