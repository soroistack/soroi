import { appUrl } from "@soroi/suite";
import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { Landing } from "~/features/landing/components/Landing";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

import landingCss from "~/features/landing/landing.css?url";

// "/" is the map for everyone, so the landing page has its own address.
export const Route = createFileRoute("/about")({
  head: () => {
    const { meta } = landingHead("map", SOROI_DOMAIN, landingShots);
    const url = appUrl("map", SOROI_DOMAIN, "/about");
    return {
      meta: [...meta, { property: "og:url", content: url }],
      links: [
        { rel: "canonical", href: url },
        { rel: "stylesheet", href: landingCss },
      ],
    };
  },
  component: Landing,
});
