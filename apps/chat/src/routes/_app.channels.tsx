import { createFileRoute } from "@tanstack/react-router";
import { BrowsePage } from "~/features/channels/components/BrowsePage";

export const Route = createFileRoute("/_app/channels")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.channels.browse.queryOptions(),
    ),
  head: () => ({ meta: [{ title: "All channels · Soroi Chat" }] }),
  component: BrowsePage,
});
