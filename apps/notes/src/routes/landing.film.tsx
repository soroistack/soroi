import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { FilmLanding } from "~/features/landing/film/components/FilmLanding";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

import filmCss from "~/features/landing/film/film.css?url";

// A draft of the new landing page (KAA-150). Nothing links to it.
export const Route = createFileRoute("/landing/film")({
  head: () => {
    const head = landingHead("notes", SOROI_DOMAIN, landingShots);
    return {
      meta: [...head.meta, { name: "robots", content: "noindex" }],
      links: [...head.links, { rel: "stylesheet", href: filmCss }],
    };
  },
  component: FilmLanding,
});
