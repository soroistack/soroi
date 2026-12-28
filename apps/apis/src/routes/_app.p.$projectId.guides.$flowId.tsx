import { createFileRoute } from "@tanstack/react-router";
import { ProjectGuide } from "~/features/projects/components/ProjectGuide";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/p/$projectId/guides/$flowId")({
  loader: async ({ context, params }) => {
    const { flow } = await notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.projects.flow.queryOptions({
          id: params.projectId,
          flowId: params.flowId,
        }),
      ),
    );
    return { title: flow.name };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.title ?? "Guide"} · Soroi APIs` }],
  }),
  component: ProjectGuide,
});
