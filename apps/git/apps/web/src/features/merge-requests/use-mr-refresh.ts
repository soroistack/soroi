import { useQueryClient } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

// After a change, every merge request view and the repo header (open count, branches) load again.
export function useMrRefresh() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: trpc.mergeRequests.pathKey() }),
      queryClient.invalidateQueries({ queryKey: trpc.browse.pathKey() }),
    ]);
  };
}
