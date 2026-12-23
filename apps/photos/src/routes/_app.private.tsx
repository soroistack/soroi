import { createFileRoute } from "@tanstack/react-router";
import { photoSearch } from "~/features/media/photo-search";
import { prefetchPhoto } from "~/features/media/prefetch";
import { PrivatePage } from "~/features/private/components/PrivatePage";
import { lockPrivate } from "~/features/private/functions";

export const Route = createFileRoute("/_app/private")({
  validateSearch: photoSearch,
  loaderDeps: ({ search }) => ({ photo: search.photo }),
  loader: async ({ context, deps }) => {
    const status = await context.queryClient.fetchQuery(
      context.trpc.private.status.queryOptions(),
    );
    if (status.unlocked)
      await Promise.all([
        context.queryClient.ensureQueryData(
          context.trpc.private.items.queryOptions(),
        ),
        prefetchPhoto(context, deps.photo),
      ]);
    return { today: context.today };
  },
  // Like a phone's locked folder: leaving the page locks it.
  onLeave: ({ context }) => {
    void lockPrivate().then(() =>
      context.queryClient.removeQueries({
        queryKey: context.trpc.private.pathKey(),
      }),
    );
  },
  head: () => ({ meta: [{ title: "Private · Soroi Photos" }] }),
  component: PrivatePage,
});
