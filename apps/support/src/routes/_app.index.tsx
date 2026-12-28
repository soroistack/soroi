import { landingHead } from "@soroi/ui";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

import landingCss from "~/features/landing/landing.css?url";

// Signed in, the home page is the inbox.
export const Route = createFileRoute("/_app/")({
  loader: ({ context }) => {
    if (context.landing) return;
    throw redirect({ to: "/inbox" });
  },
  head: ({ match }) => {
    if (!match.context.landing) return { meta: [{ title: "Soroi Support" }] };
    const { meta, links } = landingHead("support", SOROI_DOMAIN, landingShots);
    return { meta, links: [...links, { rel: "stylesheet", href: landingCss }] };
  },
  component: () => null,
});
