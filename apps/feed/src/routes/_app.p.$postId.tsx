import { createFileRoute } from "@tanstack/react-router";
import { PostPage } from "~/features/posts/components/PostPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/p/$postId")({
  loader: async ({ context, params }) => {
    const found = await notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.posts.get.queryOptions({ postId: params.postId }),
      ),
    );
    return { author: found.post.author.name };
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData
          ? `Post by ${loaderData.author} · Soroi Feed`
          : "Soroi Feed",
      },
    ],
  }),
  component: PostPage,
});
