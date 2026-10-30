import { createFileRoute, notFound } from "@tanstack/react-router";
import { AdminDomains } from "~/features/admin/components/AdminDomains";

export const Route = createFileRoute("/_app/admin/domains")({
  beforeLoad: ({ context }) => {
    if (!context.operatorAccess.can["domains.manage"]) throw notFound();
  },
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.domains.admin.overview.queryOptions(),
    );
  },
  component: AdminDomains,
});
