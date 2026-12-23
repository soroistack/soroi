import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { DecksPage } from "~/features/decks/components/DecksPage";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

import landingCss from "~/features/landing/landing.css?url";

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) =>
    context.landing
      ? undefined
      : context.queryClient.ensureQueryData(
          context.trpc.decks.list.queryOptions(),
        ),
  head: ({ match }) => {
    if (!match.context.landing)
      return { meta: [{ title: "Decks · Soroi Slides" }] };
    const { meta, links } = landingHead("slides", SOROI_DOMAIN, landingShots);
    return { meta, links: [...links, { rel: "stylesheet", href: landingCss }] };
  },
  component: DecksPage,
});
