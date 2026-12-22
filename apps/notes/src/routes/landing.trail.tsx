import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import { TrailLanding } from "~/features/landing/trail/components/TrailLanding";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

import trailCss from "~/features/landing/trail/trail.css?url";

// A draft of the new landing page (KAA-150). Nothing links to it.
export const Route = createFileRoute("/landing/trail")({
  head: () => {
    const head = landingHead("notes", SOROI_DOMAIN, landingShots);
    return {
      meta: [...head.meta, { name: "robots", content: "noindex" }],
      links: [...head.links, { rel: "stylesheet", href: trailCss }],
    };
  },
  component: TrailLanding,
});
