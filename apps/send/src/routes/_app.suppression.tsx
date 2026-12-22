import { createFileRoute } from "@tanstack/react-router";
import { SuppressionPage } from "~/features/suppressions/components/SuppressionPage";

export const Route = createFileRoute("/_app/suppression")({
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.health.get.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.suppressions.list.queryOptions({ query: "" }),
      ),
    ]);
  },
  head: () => ({ meta: [{ title: "Suppression · Soroi Send" }] }),
  component: SuppressionPage,
});
