import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

// False during server rendering and hydration, true after. Browser-only state renders after that.
export function useIsClient() {
  return useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
}
