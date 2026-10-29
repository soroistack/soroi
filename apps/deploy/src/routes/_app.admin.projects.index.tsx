import { createFileRoute, notFound } from "@tanstack/react-router";
import { ProjectList } from "~/features/admin/components/ProjectList";

export const Route = createFileRoute("/_app/admin/projects/")({
  beforeLoad: ({ context }) => {
    if (!context.operatorAccess.can["projects.view"]) throw notFound();
  },
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.admin.projects.list.queryOptions(),
    );
  },
  component: ProjectList,
});
