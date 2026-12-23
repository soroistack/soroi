import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { deckTitle, presentedSlides } from "~/features/decks/deck";
import { Presenter } from "~/features/present/components/Presenter";
import { Logo } from "~/features/shell/components/Logo";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/s/$shareId");

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "long",
  timeZone: "UTC",
});

// The public link shows the deck as a presentation, with a button for full screen.
export function SharedDeck() {
  const { shareId } = route.useParams();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.decks.shared.queryOptions({ shareId }),
  );
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col gap-4 px-4 py-5 sm:px-8">
      <div className="text-fg-subtle text-caption flex items-center justify-between gap-4">
        <a
          href="https://soroi.dev"
          className="hover:text-fg flex items-center gap-2"
        >
          <Logo className="size-5" />
          Soroi Slides
        </a>
        <span>Updated {dateFormat.format(data.updatedAt)}</span>
      </div>
      <h1 className="text-xl font-medium">{deckTitle(data.title)}</h1>
      <Presenter
        slides={presentedSlides(data.slides)}
        look={data.look}
        mode="inline"
      />
      <p className="text-fg-subtle text-caption">
        Arrow keys or a click move between slides.
      </p>
    </div>
  );
}
