import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { prefetchPhoto } from "~/features/media/prefetch";
import { SearchPage } from "~/features/search/components/SearchPage";

export const Route = createFileRoute("/_app/search")({
  validateSearch: z.object({
    q: z.string().max(200).catch("").default(""),
    photo: z.string().optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => search,
  loader: async ({ context, deps }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.media.search.queryOptions({ q: deps.q }),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.media.labelStats.queryOptions(),
      ),
      prefetchPhoto(context, deps.photo),
    ]);
    return { today: context.today };
  },
  head: ({ match }) => ({
    meta: [{ title: `${match.search.q || "Search"} · Soroi Photos` }],
  }),
  component: SearchPage,
});
