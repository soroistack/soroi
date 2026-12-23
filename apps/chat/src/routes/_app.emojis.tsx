import { createFileRoute } from "@tanstack/react-router";
import { EmojisPage } from "~/features/emojis/components/EmojisPage";

export const Route = createFileRoute("/_app/emojis")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.emojis.list.queryOptions(),
    ),
  head: () => ({ meta: [{ title: "Emojis · Soroi Chat" }] }),
  component: EmojisPage,
});
