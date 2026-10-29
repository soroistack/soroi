import { createFileRoute } from "@tanstack/react-router";
import { AdminOverview } from "~/features/admin/components/AdminOverview";

export const Route = createFileRoute("/_app/admin/")({
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.admin.overview.queryOptions(),
    );
  },
  component: AdminOverview,
});
