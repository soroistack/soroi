import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useTRPC } from "~/platform/trpc-client";

// A burst of changes (an agent adding 20 issues) becomes one reload.
const SETTLE_MS = 150;

// Reloads the board when anyone in the workspace changes something: another member, another tab or an agent.
export function useLiveBoard() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  // effect: the EventSource is a browser connection that lives as long as the board is open.
  useEffect(() => {
    const source = new EventSource("/api/live");
    let timer: ReturnType<typeof setTimeout> | undefined;
    let connected = false;

    const reload = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        // A running change of this tab reloads the board itself when it settles.
        if (queryClient.isMutating() > 0) return;
        void queryClient.invalidateQueries({ queryKey: trpc.issues.pathKey() });
        void queryClient.invalidateQueries({
          queryKey: trpc.workspaces.pathKey(),
        });
      }, SETTLE_MS);
    };

    source.addEventListener("change", reload);
    // After a dropped connection, changes made in the gap are missed. Reload once on reconnect.
    source.addEventListener("open", () => {
      if (connected) reload();
      connected = true;
    });

    return () => {
      clearTimeout(timer);
      source.close();
    };
  }, [queryClient, trpc]);
}
