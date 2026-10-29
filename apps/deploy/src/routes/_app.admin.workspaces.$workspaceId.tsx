import { createFileRoute, notFound } from "@tanstack/react-router";
import { AdminWorkspaceDetail } from "~/features/admin/components/AdminWorkspaceDetail";

export const Route = createFileRoute("/_app/admin/workspaces/$workspaceId")({
  beforeLoad: ({ context }) => {
    if (!context.operatorAccess.can["workspaces.view"]) throw notFound();
  },
  loader: async ({ context, params }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.admin.workspaces.get.queryOptions(params),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.admin.workspaces.billing.queryOptions(params),
      ),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { workspaceId } = Route.useParams();
  return <AdminWorkspaceDetail workspaceId={workspaceId} />;
}
