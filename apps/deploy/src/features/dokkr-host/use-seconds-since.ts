import { useSyncExternalStore } from "react";

function subscribe(onTick: () => void) {
  const timer = setInterval(onTick, 1_000);
  return () => clearInterval(timer);
}

// The server render has no clock to share with hydration, so it gets null and prints no seconds.
export function useSecondsSince(time: number) {
  return useSyncExternalStore(
    subscribe,
    () => Math.max(0, Math.floor((Date.now() - time) / 1_000)),
    () => null,
  );
}
