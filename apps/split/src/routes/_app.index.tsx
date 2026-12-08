import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { GroupList } from "~/features/groups/components/GroupList";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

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
  head: ({ match }) =>
    match.context.landing
      ? landingHead("split", SOROI_DOMAIN, landingShots)
      : { meta: [{ title: "Soroi Split" }] },
  component: GroupList,
});
