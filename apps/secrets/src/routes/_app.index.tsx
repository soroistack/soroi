import { createFileRoute } from "@tanstack/react-router";
import { ProjectsPage } from "~/features/projects/components/ProjectsPage";

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.projects.list.queryOptions(),
    ),
  head: () => ({ meta: [{ title: "Projects · Soroi Secrets" }] }),
  component: ProjectsPage,
});
