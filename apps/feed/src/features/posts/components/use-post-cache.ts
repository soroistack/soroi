import type { InfiniteData } from "@tanstack/react-query";
import type { FeedPage, FeedPost } from "~/platform/router-types";
import { useQueryClient } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

type PostQuery = { post: FeedPost; now: Date };

// Changes one post in every cached feed and on its own page, so a reaction shows at once.
export function usePostCache() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  function patch(postId: string, change: (post: FeedPost) => FeedPost) {
    queryClient.setQueriesData<InfiniteData<FeedPage>>(
      trpc.posts.feed.pathFilter(),
      (data) =>
        data && {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            posts: page.posts.map((item) =>
              item.id === postId ? change(item) : item,
            ),
          })),
        },
    );
    queryClient.setQueryData<PostQuery>(
      trpc.posts.get.queryKey({ postId }),
      (data) => data && { ...data, post: change(data.post) },
    );
  }

  // Refetches what the server holds, after the change went through or failed.
  function refresh() {
    void queryClient.invalidateQueries(trpc.posts.feed.pathFilter());
    void queryClient.invalidateQueries(trpc.posts.get.pathFilter());
  }

  return { patch, refresh };
}
