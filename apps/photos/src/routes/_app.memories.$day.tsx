import { createFileRoute, notFound } from "@tanstack/react-router";
import { photoSearch } from "~/features/media/photo-search";
import { prefetchPhoto } from "~/features/media/prefetch";
import { MemoryPage } from "~/features/memories/components/MemoryPage";

export const Route = createFileRoute("/_app/memories/$day")({
  validateSearch: photoSearch,
  loaderDeps: ({ search }) => ({ photo: search.photo }),
  loader: async ({ context, params, deps }) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(params.day)) throw notFound();
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.media.day.queryOptions({ day: params.day }),
      ),
      prefetchPhoto(context, deps.photo),
    ]);
    return { today: context.today };
  },
  head: () => ({ meta: [{ title: "Memories · Soroi Photos" }] }),
  component: MemoryPage,
});
