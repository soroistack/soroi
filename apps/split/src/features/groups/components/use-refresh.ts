import { useQueryClient } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

// After a change, the group page and the group list both show new balances.
export function useRefresh(groupId?: string) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: trpc.groups.list.queryKey() }),
      groupId
        ? queryClient.invalidateQueries({
            queryKey: trpc.entries.group.queryKey({ groupId }),
          })
        : null,
    ]);
}
