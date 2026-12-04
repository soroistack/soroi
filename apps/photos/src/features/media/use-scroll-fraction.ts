import type { ScrubMonth } from "~/features/media/scrubber";
import { useSyncExternalStore } from "react";
import { fractionFor, SCROLLER_ID } from "~/features/media/scrubber";

function subscribe(onChange: () => void) {
  const scroller = document.getElementById(SCROLLER_ID);
  scroller?.addEventListener("scroll", onChange, { passive: true });
  window.addEventListener("resize", onChange);
  return () => {
    scroller?.removeEventListener("scroll", onChange);
    window.removeEventListener("resize", onChange);
  };
}

// Where the page is scrolled, as a share of the timeline rail. The server renders the top.
export function useScrollFraction(layout: ScrubMonth[]) {
  return useSyncExternalStore(
    subscribe,
    () => {
      const scroller = document.getElementById(SCROLLER_ID);
      return scroller ? fractionFor(scroller, layout) : 0;
    },
    () => 0,
  );
}
