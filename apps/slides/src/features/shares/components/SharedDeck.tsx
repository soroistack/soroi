import { lazy, Suspense } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ClientOnly, getRouteApi } from "@tanstack/react-router";
import { serveAssetsLocally } from "~/features/canvas/assets";
import { deckTitle } from "~/features/decks/scene";
import { Logo } from "~/features/shell/components/Logo";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/s/$shareId");

const Presenter = lazy(() => {
  serveAssetsLocally();
  return import("~/features/canvas/components/SharedPresenter");
});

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
  const stage = <div className="aspect-video w-full rounded-xl bg-white" />;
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
      <ClientOnly fallback={stage}>
        <Suspense fallback={stage}>
          <Presenter
            elements={data.elements}
            slideOrder={data.slideOrder}
            files={data.files}
          />
        </Suspense>
      </ClientOnly>
      <p className="text-fg-subtle text-caption">
        Arrow keys or a click move between slides.
      </p>
    </div>
  );
}
