import { createFileRoute, redirect } from "@tanstack/react-router";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/events/$eventId")({
  loader: async ({ context, params }) => {
    const { project, issueId } = await notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.issues.byEvent.queryOptions({ eventId: params.eventId }),
      ),
    );
    throw redirect({
      to: "/p/$project/issues/$issueId",
      params: { project, issueId: String(issueId) },
      search: { event: params.eventId },
      replace: true,
    });
  },
});
