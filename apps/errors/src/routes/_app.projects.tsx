import { createFileRoute } from "@tanstack/react-router";
import { ProjectList } from "~/features/projects/components/ProjectList";

export const Route = createFileRoute("/_app/projects")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.projects.list.queryOptions(),
    ),
  head: () => ({ meta: [{ title: "Projects · Soroi Monitor" }] }),
  component: ProjectList,
});
