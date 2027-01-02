import { useSyncExternalStore } from "react";
import { useMatch } from "@tanstack/react-router";

const TICK_MS = 10_000;

function tickEvery(ms: number) {
  return (onTick: () => void) => {
    const timer = setInterval(onTick, ms);
    return () => clearInterval(timer);
  };
}

const everyTick = tickEvery(TICK_MS);
const everySecond = tickEvery(1000);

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
    stepMs < TICK_MS ? everySecond : everyTick,
    () => Math.floor(Date.now() / stepMs) * stepMs,
    () => renderedAt ?? 0,
  );
  return new Date(now);
}
