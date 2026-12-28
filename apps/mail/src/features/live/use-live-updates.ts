import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";

const PAUSE = 700;

// Keeps open pages current: the server sends an event for every change in the person's mail, also what an
// agent did over MCP. An import sends hundreds, so the pages reload at most every 0.7 seconds.
export function useLiveUpdates() {
  const queryClient = useQueryClient();
  useEffect(() => {
    const source = new EventSource("/api/events");
    let timer: number | null = null;
    let connected = false;
    const reload = () => {
      timer ??= window.setTimeout(() => {
        timer = null;
        // The page is ahead of the server while a change is on its way.
        if (queryClient.isMutating() > 0) return reload();
        void queryClient.invalidateQueries();
      }, PAUSE);
    };
    source.onopen = () => {
      if (connected) reload();
      connected = true;
    };
    source.onmessage = reload;
    return () => {
      source.close();
      if (timer) window.clearTimeout(timer);
    };
  }, [queryClient]);
}
