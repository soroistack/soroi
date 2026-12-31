import { createFileRoute } from "@tanstack/react-router";
import { WebhooksPage } from "~/features/webhooks/components/WebhooksPage";

export const Route = createFileRoute("/_app/webhooks")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.webhooks.list.queryOptions(),
    ),
  head: () => ({ meta: [{ title: "Webhooks · Soroi Send" }] }),
  component: WebhooksPage,
});
