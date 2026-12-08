import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { landingShots } from "~/features/landing/landing-shots";
import { feedQuery } from "~/features/posts/components/feed-query";
import { FeedPage } from "~/features/posts/components/FeedPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export const Route = createFileRoute("/_app/")({
  validateSearch: z.object({
    group: z.uuid().optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => ({ group: search.group }),
  loader: async ({ context, deps }) => {
    if (context.landing) return;
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.groups.list.queryOptions(),
      ),
      notFoundOnMissing(
        context.queryClient.ensureInfiniteQueryData(
          feedQuery(context.trpc, deps.group ?? null),
        ),
      ),
    ]);
  },
  head: ({ match }) =>
    match.context.landing
      ? landingHead("feed", SOROI_DOMAIN, landingShots)
      : { meta: [{ title: "Soroi Feed" }] },
  component: FeedPage,
});
