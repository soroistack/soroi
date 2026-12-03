import { createFileRoute } from "@tanstack/react-router";
import { TrashPage } from "~/features/media/components/TrashPage";
import { photoSearch } from "~/features/media/photo-search";

export const Route = createFileRoute("/_app/trash")({
  validateSearch: photoSearch,
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.media.trash.queryOptions(),
    );
    return { today: context.today };
  },
  head: () => ({ meta: [{ title: "Trash · Soroi Photos" }] }),
  component: TrashPage,
});
