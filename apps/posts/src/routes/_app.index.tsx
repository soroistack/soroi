import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import { PostsPage } from "~/features/posts/components/PostsPage";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export const Route = createFileRoute("/_app/")({
  loader: async ({ context }) => {
    if (context.landing) return;
    await context.queryClient.ensureQueryData(
      context.trpc.posts.list.queryOptions(),
    );
  },
  head: ({ match }) =>
    match.context.landing
      ? landingHead("posts", SOROI_DOMAIN, landingShots)
      : { meta: [{ title: "Posts · Soroi Posts" }] },
  component: PostsPage,
});
