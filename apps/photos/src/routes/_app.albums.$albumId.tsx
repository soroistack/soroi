import { createFileRoute } from "@tanstack/react-router";
import { AlbumPage } from "~/features/albums/components/AlbumPage";
import { photoSearch } from "~/features/media/photo-search";
import { prefetchPhoto } from "~/features/media/prefetch";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/albums/$albumId")({
  validateSearch: photoSearch,
  loaderDeps: ({ search }) => ({ photo: search.photo }),
  loader: async ({ context, params, deps }) => {
    const [album] = await Promise.all([
      notFoundOnMissing(
        context.queryClient.ensureQueryData(
          context.trpc.albums.get.queryOptions({ id: params.albumId }),
        ),
      ),
      prefetchPhoto(context, deps.photo),
    ]);
    return { today: context.today, title: album.title };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.title ?? "Album"} · Soroi Photos` }],
  }),
  component: AlbumPage,
});
