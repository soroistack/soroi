import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { IssuePage } from "~/features/issues/components/IssuePage";

export const Route = createFileRoute("/_app/p/$project/issues/$issueId")({
  validateSearch: z.object({ event: z.string().optional().catch(undefined) }),
  loaderDeps: ({ search }) => ({ event: search.event }),
  loader: async ({ context, params, deps }) => {
    const detail = await context.queryClient.ensureQueryData(
      context.trpc.issues.get.queryOptions({
        project: params.project,
        issueId: Number(params.issueId),
        eventId: deps.event,
      }),
    );
    return { title: detail.issue.title };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.title ?? "Issue"} · Soroi Monitor` }],
  }),
  component: IssuePage,
});
