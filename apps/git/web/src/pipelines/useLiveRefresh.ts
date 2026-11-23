import { useEffect } from "react";
import { refresh } from "../app/router";

// useLiveRefresh reloads the page data every few seconds while something still runs. It needs a timer,
// so it is an effect.
export function useLiveRefresh(active: boolean, everyMs = 3000) {
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, everyMs);
    return () => window.clearInterval(id);
  }, [active, everyMs]);
}
