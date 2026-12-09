import { createFileRoute } from "@tanstack/react-router";
import { TrashPage } from "~/features/browser/components/TrashPage";

export const Route = createFileRoute("/_app/trash")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.nodes.trash.queryOptions(),
    ),
  head: () => ({ meta: [{ title: "Trash · Soroi Files" }] }),
  component: TrashPage,
});
