import { createFileRoute } from "@tanstack/react-router";
import { SharedAlbumPage } from "~/features/albums/components/SharedAlbumPage";
import { todayIn } from "~/features/media/dates";
import { photoSearch } from "~/features/media/photo-search";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

// A public album link. It needs no session.
export const Route = createFileRoute("/s/$token")({
  validateSearch: photoSearch,
  loader: async ({ context, params }) => {
    const album = await notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.albums.shared.queryOptions({ token: params.token }),
      ),
    );
    return { today: todayIn("UTC"), title: album.title };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.title ?? "Shared album"} · Soroi Photos` },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SharedAlbumPage,
});
