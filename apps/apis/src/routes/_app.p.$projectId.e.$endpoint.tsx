import { createFileRoute } from "@tanstack/react-router";
import { endpointKey } from "~/features/api-doc/api-doc";
import { ProjectEndpoint } from "~/features/projects/components/ProjectEndpoint";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/p/$projectId/e/$endpoint")({
  loader: async ({ context, params }) => {
    const endpoint = await notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.projects.endpoint.queryOptions({
          id: params.projectId,
          slug: params.endpoint,
        }),
      ),
    );
    return { title: endpoint.name ?? endpointKey(endpoint) };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.title ?? "Endpoint"} · Soroi APIs` }],
  }),
  component: ProjectEndpoint,
});
