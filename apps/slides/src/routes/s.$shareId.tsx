import { createFileRoute } from "@tanstack/react-router";
import { deckTitle } from "~/features/decks/scene";
import { SharedDeck } from "~/features/shares/components/SharedDeck";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/s/$shareId")({
  loader: ({ context, params }) =>
    notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.decks.shared.queryOptions({ shareId: params.shareId }),
      ),
    ),
  head: ({ loaderData }) => ({
    meta: [
      { title: `${deckTitle(loaderData?.title ?? "")} · Soroi Slides` },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: SharedDeck,
});
