import type { QueryKey } from "@tanstack/react-query";
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";

// Loads the page data again every few seconds while something still runs.
export function useLiveRefresh(
  queryKey: QueryKey,
  active: boolean,
  everyMs = 3000,
) {
  const queryClient = useQueryClient();
  const key = JSON.stringify(queryKey);
  // effect: a timer refreshes live data while a pipeline or runner works, and stops when it is done.
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible")
        void queryClient.invalidateQueries({
          queryKey: JSON.parse(key) as QueryKey,
        });
    }, everyMs);
    return () => window.clearInterval(id);
  }, [active, everyMs, key, queryClient]);
}
