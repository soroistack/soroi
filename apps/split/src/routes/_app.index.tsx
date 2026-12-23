import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { GroupList } from "~/features/groups/components/GroupList";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

import landingCss from "~/features/landing/landing.css?url";

export const Route = createFileRoute("/_app/")({
  loader: async ({ context }) => {
    if (context.landing) return;
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.groups.list.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.groups.members.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.payments.mine.queryOptions(),
      ),
    ]);
  },
  head: ({ match }) => {
    if (!match.context.landing) return { meta: [{ title: "Soroi Split" }] };
    const { meta, links } = landingHead("split", SOROI_DOMAIN, landingShots);
    return { meta, links: [...links, { rel: "stylesheet", href: landingCss }] };
  },
  component: GroupList,
});
