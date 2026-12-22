import { createFileRoute } from "@tanstack/react-router";
import { LinkedPage } from "~/features/browser/components/LinkedPage";

export const Route = createFileRoute("/_app/documents")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.nodes.linked.queryOptions(),
    ),
  head: () => ({ meta: [{ title: "Docs and Sheets · Soroi Files" }] }),
  component: LinkedPage,
});
