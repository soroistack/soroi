import { useSuspenseQuery } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

// Polls while the post waits for the team's AI agent, then stops.
export function usePost(postId: string) {
  const trpc = useTRPC();
  return useSuspenseQuery({
    ...trpc.posts.get.queryOptions({ postId }),
    refetchInterval: (query) => (query.state.data?.post.request ? 2000 : false),
  });
}

export function usePostList() {
  const trpc = useTRPC();
  return useSuspenseQuery({
    ...trpc.posts.list.queryOptions(),
    refetchInterval: (query) =>
      query.state.data?.posts.some((row) => row.request) ? 4000 : false,
  });
}
