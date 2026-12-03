import { createFileRoute } from "@tanstack/react-router";
import { FavoritesPage } from "~/features/media/components/FavoritesPage";
import { photoSearch } from "~/features/media/photo-search";
import { prefetchPhoto } from "~/features/media/prefetch";

export const Route = createFileRoute("/_app/favorites")({
  validateSearch: photoSearch,
  loaderDeps: ({ search }) => ({ photo: search.photo }),
  loader: async ({ context, deps }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.media.favorites.queryOptions(),
      ),
      prefetchPhoto(context, deps.photo),
    ]);
    return { today: context.today };
  },
  head: () => ({ meta: [{ title: "Favorites · Soroi Photos" }] }),
  component: FavoritesPage,
});
