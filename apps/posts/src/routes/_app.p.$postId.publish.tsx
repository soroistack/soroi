import { createFileRoute } from "@tanstack/react-router";
import { PublishPage } from "~/features/social/components/PublishPage";

export const Route = createFileRoute("/_app/p/$postId/publish")({
  loader: ({ context, params }) =>
    Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.social.profiles.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.social.ofPost.queryOptions({ postId: params.postId }),
      ),
    ]),
  component: PublishPage,
});
