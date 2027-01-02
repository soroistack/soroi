import { landingHead } from "@soroi/ui";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

import landingCss from "~/features/landing/landing.css?url";

export const Route = createFileRoute("/_app/")({
  beforeLoad: ({ context }) => {
    if (!context.landing) throw redirect({ to: "/newsletters" });
  },
  head: () => {
    const { meta, links } = landingHead(
      "newsletters",
      SOROI_DOMAIN,
      landingShots,
    );
    return { meta, links: [...links, { rel: "stylesheet", href: landingCss }] };
  },
});
