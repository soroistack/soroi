import { useSyncExternalStore } from "react";
import { useMatch } from "@tanstack/react-router";

const TICK_MS = 10_000;

function subscribe(onTick: () => void) {
  const timer = setInterval(onTick, TICK_MS);
  return () => clearInterval(timer);
}

// The current time in whole steps, for "2 h ago" labels. The server render and hydration use
// the time the `_app` loader ran on the server, so both print the same text. After that the
// browser's own clock takes over.
export function useNow(stepMs = 60_000) {
  const renderedAt = useMatch({
    from: "/_app",
    shouldThrow: false,
    select: (match) => match.loaderData?.renderedAt,
  });
  const now = useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / stepMs) * stepMs,
    () => renderedAt ?? 0,
  );
  return new Date(now);
}
