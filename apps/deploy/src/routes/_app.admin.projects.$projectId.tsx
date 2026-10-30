import { createFileRoute, notFound } from "@tanstack/react-router";
import { ProjectDetailView } from "~/features/admin/components/ProjectDetailView";

export const Route = createFileRoute("/_app/admin/projects/$projectId")({
  beforeLoad: ({ context }) => {
    if (!context.operatorAccess.can["projects.view"]) throw notFound();
  },
  loader: async ({ context, params }) => {
    const project = await context.queryClient.ensureQueryData(
      context.trpc.admin.projects.get.queryOptions(params),
    );
    if (project.purpose === "backups") {
      await context.queryClient.ensureQueryData(
        context.trpc.backupBoxes.list.queryOptions(params),
      );
    }
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { projectId } = Route.useParams();
  return <ProjectDetailView projectId={projectId} />;
}
