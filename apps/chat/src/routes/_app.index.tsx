import { landingHead } from "@soroi/ui";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { homeChannel } from "~/features/channels/home-channel";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

import landingCss from "~/features/landing/landing.css?url";

// Signed in, the home page is #general.
export const Route = createFileRoute("/_app/")({
  loader: async ({ context }) => {
    if (context.landing) return;
    const sidebar = await context.queryClient.ensureQueryData(
      context.trpc.channels.sidebar.queryOptions(),
    );
    const home = homeChannel(sidebar.channels);
    if (home)
      throw redirect({ to: "/c/$channelId", params: { channelId: home.id } });
    throw redirect({ to: "/channels" });
  },
  head: ({ match }) => {
    if (!match.context.landing) return { meta: [{ title: "Soroi Chat" }] };
    const { meta, links } = landingHead("chat", SOROI_DOMAIN, landingShots);
    return { meta, links: [...links, { rel: "stylesheet", href: landingCss }] };
  },
  component: () => null,
});
