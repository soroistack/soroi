import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import { PrototypeList } from "~/features/prototypes/components/PrototypeList";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export const Route = createFileRoute("/_app/")({
  loader: async ({ context }) => {
    if (context.landing) return;
    await context.queryClient.ensureQueryData(
      context.trpc.prototypes.list.queryOptions(),
    );
  },
  head: ({ match }) =>
    match.context.landing
      ? landingHead("design", SOROI_DOMAIN, landingShots)
      : { meta: [{ title: "Prototypes · Soroi Design" }] },
  component: PrototypeList,
});
