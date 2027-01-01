import { landingHead } from "@soroi/ui";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

import landingCss from "~/features/landing/landing.css?url";

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) => {
    if (context.landing) return;
    throw redirect({ to: "/mail" });
  },
  head: ({ match }) => {
    if (!match.context.landing) return { meta: [{ title: "Soroi Mail" }] };
    const { meta, links } = landingHead("mail", SOROI_DOMAIN, landingShots);
    return { meta, links: [...links, { rel: "stylesheet", href: landingCss }] };
  },
  component: () => null,
});
