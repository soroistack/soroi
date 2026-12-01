import { useSuspenseQuery } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

// Polls while an AI job runs on the post, then stops.
export function usePost(postId: string) {
  const trpc = useTRPC();
  return useSuspenseQuery({
    ...trpc.posts.get.queryOptions({ postId }),
    refetchInterval: (query) => (query.state.data?.post.job ? 1500 : false),
  });
}

export function usePostList() {
  const trpc = useTRPC();
  return useSuspenseQuery({
    ...trpc.posts.list.queryOptions(),
    refetchInterval: (query) =>
      query.state.data?.posts.some((row) => row.job) ? 2000 : false,
  });
}
