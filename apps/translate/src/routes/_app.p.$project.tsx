import { createFileRoute } from "@tanstack/react-router";
import { ProjectLayout } from "~/features/projects/components/ProjectLayout";

export const Route = createFileRoute("/_app/p/$project")({
  loader: async ({ context, params }) => {
    const project = await context.queryClient.ensureQueryData(
      context.trpc.projects.get.queryOptions({ project: params.project }),
    );
    return { name: project.name };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.name ?? "Project"} · Soroi Translate` }],
  }),
  component: ProjectLayout,
});
