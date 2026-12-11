import { createFileRoute } from "@tanstack/react-router";
import { SharedPage } from "~/features/browser/components/SharedPage";

export const Route = createFileRoute("/_app/shared")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.nodes.shared.queryOptions(),
    ),
  head: () => ({ meta: [{ title: "Shared with me · Soroi Files" }] }),
  component: SharedPage,
});
