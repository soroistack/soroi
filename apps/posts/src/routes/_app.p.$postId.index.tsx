import { createFileRoute } from "@tanstack/react-router";
import { DesignPage } from "~/features/designs/components/DesignPage";

export const Route = createFileRoute("/_app/p/$postId/")({
  // The post types the post's design language offers, for "Start a design".
  loader: async ({ context, params }) => {
    const detail = await context.queryClient.ensureQueryData(
      context.trpc.posts.get.queryOptions({ postId: params.postId }),
    );
    await context.queryClient.ensureQueryData(
      context.trpc.postTypes.list.queryOptions({
        languageId: detail.post.languageId,
      }),
    );
  },
  component: DesignPage,
});
