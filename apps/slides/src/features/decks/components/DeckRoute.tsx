import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { DeckScreen } from "~/features/decks/components/DeckScreen";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/d/$deckId");

// The key remounts the canvas and its save queue when you open another deck.
export function DeckRoute() {
  const { deckId } = route.useParams();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.decks.get.queryOptions({ deckId }));
  return <DeckScreen key={deckId} data={data} />;
}
