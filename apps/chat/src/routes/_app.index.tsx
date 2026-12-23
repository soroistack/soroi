import { landingHead } from "@soroi/ui";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

// Signed in, the home page is #general.
export const Route = createFileRoute("/_app/")({
  loader: async ({ context }) => {
    if (context.landing) return;
    const sidebar = await context.queryClient.ensureQueryData(
      context.trpc.channels.sidebar.queryOptions(),
    );
    const home =
      sidebar.channels.find((item) => item.isDefault) ?? sidebar.channels[0];
    if (home)
      throw redirect({ to: "/c/$channelId", params: { channelId: home.id } });
    throw redirect({ to: "/channels" });
  },
  head: ({ match }) =>
    match.context.landing
      ? landingHead("chat", SOROI_DOMAIN, landingShots)
      : { meta: [{ title: "Soroi Chat" }] },
  component: () => null,
});
