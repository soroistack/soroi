import { createFileRoute } from "@tanstack/react-router";
import { AdminOverview } from "~/features/admin/components/AdminOverview";

export const Route = createFileRoute("/_app/admin/")({
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.admin.overview.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.domains.admin.overview.queryOptions(),
      ),
    ]);
  },
  component: AdminOverview,
});
