import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { MapPage } from "~/features/map/components/MapPage";
import { prefetchPhoto } from "~/features/media/prefetch";

export const Route = createFileRoute("/_app/map")({
  validateSearch: z.object({
    focus: z.string().optional().catch(undefined),
    photo: z.string().optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => ({ photo: search.photo }),
  loader: async ({ context, deps }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.media.places.queryOptions(),
      ),
      prefetchPhoto(context, deps.photo),
    ]);
  },
  head: () => ({ meta: [{ title: "Map · Soroi Photos" }] }),
  component: MapPage,
});
