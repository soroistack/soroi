import { createFileRoute } from "@tanstack/react-router";
import { PostLayout } from "~/features/posts/components/PostLayout";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/p/$postId")({
  loader: async ({ context, params }) => {
    const [detail] = await Promise.all([
      notFoundOnMissing(
        context.queryClient.ensureQueryData(
          context.trpc.posts.get.queryOptions({ postId: params.postId }),
        ),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.languages.list.queryOptions(),
      ),
    ]);
    return { title: detail.post.title };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.title ?? "Post"} · Soroi Marketing` }],
  }),
  component: PostLayout,
});
