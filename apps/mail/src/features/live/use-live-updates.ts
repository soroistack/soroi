import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";

const PAUSE = 700;

export function useLiveUpdates() {
  const queryClient = useQueryClient();
  useEffect(() => {
    const source = new EventSource("/api/events");
    let timer: number | null = null;
    let connected = false;
    const reload = () => {
      timer ??= window.setTimeout(() => {
        timer = null;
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
