import { createFileRoute } from "@tanstack/react-router";
import { ConnectPage } from "~/features/api-tokens/components/ConnectPage";

export const Route = createFileRoute("/_app/connect")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.apiTokens.list.queryOptions(),
    ),
  head: () => ({ meta: [{ title: "Connect AI · Soroi Marketing" }] }),
  component: ConnectPage,
});
