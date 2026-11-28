import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useTRPC } from "~/platform/trpc-client";

// Loads the workspace page and the shell again, because the switcher shows names and roles too.
export function useRefreshWorkspace() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const router = useRouter();
  return async () => {
    await queryClient.invalidateQueries({
      queryKey: trpc.workspaces.page.queryKey(),
    });
    await router.invalidate();
  };
}
