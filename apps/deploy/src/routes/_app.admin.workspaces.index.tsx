import { createFileRoute, notFound } from "@tanstack/react-router";
import { AdminWorkspaceList } from "~/features/admin/components/AdminWorkspaceList";

export const Route = createFileRoute("/_app/admin/workspaces/")({
  beforeLoad: ({ context }) => {
    if (!context.operatorAccess.can["workspaces.view"]) throw notFound();
  },
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.admin.workspaces.list.queryOptions(),
    );
  },
  component: AdminWorkspaceList,
});
