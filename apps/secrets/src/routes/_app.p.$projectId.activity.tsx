import { createFileRoute } from "@tanstack/react-router";
import { ProjectActivity } from "~/features/activity/components/ProjectActivity";

export const Route = createFileRoute("/_app/p/$projectId/activity")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(
      context.trpc.activity.list.queryOptions({ projectId: params.projectId }),
    ),
  component: ProjectActivity,
});
