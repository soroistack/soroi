import { createFileRoute } from "@tanstack/react-router";
import { ProjectList } from "~/features/projects/components/ProjectList";

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.projects.list.queryOptions(),
    ),
  head: () => ({ meta: [{ title: "Projects · Soroi Translate" }] }),
  component: ProjectList,
});
