import { createFileRoute } from "@tanstack/react-router";
import { ProjectLayout } from "~/features/projects/components/ProjectLayout";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/p/$projectId")({
  loader: async ({ context, params }) => {
    const project = await notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.projects.outline.queryOptions({ id: params.projectId }),
      ),
    );
    return { name: project.outline.name };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.name ?? "API"} · Soroi APIs` }],
  }),
  component: ProjectLayout,
});
