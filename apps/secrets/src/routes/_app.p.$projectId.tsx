import { createFileRoute } from "@tanstack/react-router";
import { ProjectLayout } from "~/features/projects/components/ProjectLayout";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/p/$projectId")({
  loader: async ({ context, params }) => {
    const people = await notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.access.people.queryOptions({
          projectId: params.projectId,
        }),
      ),
    );
    return { name: people.project.name };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.name ?? "Project"} · Soroi Secrets` }],
  }),
  component: ProjectLayout,
});
