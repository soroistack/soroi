import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { presentedSlides } from "~/features/decks/deck";
import { DeckScreen } from "~/features/editor/components/DeckScreen";
import { SpeakerView } from "~/features/present/components/SpeakerView";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/d/$deckId");

// The key remounts the editor and its save queue when you open another deck.
export function DeckRoute() {
  const { deckId } = route.useParams();
  const { speaker } = route.useSearch();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.decks.get.queryOptions({ deckId }));
  if (speaker) {
    return (
      <SpeakerView
        deckId={deckId}
        title={data.deck.title}
        slides={presentedSlides(data.deck.slides)}
        look={data.deck.look}
      />
    );
  }
  return <DeckScreen key={deckId} data={data} />;
}
