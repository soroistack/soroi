import { useSuspenseQuery } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

// The team's AI agent changes posts over MCP. A light poll shows its work without a reload.
// React Query stops polling while the tab is hidden.
export function usePost(postId: string) {
  const trpc = useTRPC();
  return useSuspenseQuery({
    ...trpc.posts.get.queryOptions({ postId }),
    refetchInterval: 3000,
  });
}

export function usePostList() {
  const trpc = useTRPC();
  return useSuspenseQuery({
    ...trpc.posts.list.queryOptions(),
    refetchInterval: 8000,
  });
}
