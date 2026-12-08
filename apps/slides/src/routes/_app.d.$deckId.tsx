import { createFileRoute } from "@tanstack/react-router";
import { DeckRoute } from "~/features/decks/components/DeckRoute";
import { deckTitle } from "~/features/decks/scene";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/d/$deckId")({
  loader: ({ context, params }) =>
    notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.decks.get.queryOptions({ deckId: params.deckId }),
      ),
    ),
  head: ({ loaderData }) => ({
    meta: [
      { title: `${deckTitle(loaderData?.deck.title ?? "")} · Soroi Slides` },
    ],
  }),
  component: DeckRoute,
});
