import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

// False on the server and during hydration, true after. Portals need document, so they wait for it.
export function useHydrated() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
