import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { DecksPage } from "~/features/decks/components/DecksPage";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) =>
    context.landing
      ? undefined
      : context.queryClient.ensureQueryData(
          context.trpc.decks.list.queryOptions(),
        ),
  head: ({ match }) =>
    match.context.landing
      ? landingHead("slides", SOROI_DOMAIN, landingShots)
      : { meta: [{ title: "Decks · Soroi Slides" }] },
  component: DecksPage,
});
