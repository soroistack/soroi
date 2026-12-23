import { createFileRoute } from "@tanstack/react-router";
import { DeckRoute } from "~/features/decks/components/DeckRoute";
import { deckTitle } from "~/features/decks/deck";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/d/$deckId")({
  // ?speaker=1 opens the speaker view of the deck, in its own window.
  validateSearch: (search: Record<string, unknown>): { speaker?: true } =>
    search.speaker ? { speaker: true } : {},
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
