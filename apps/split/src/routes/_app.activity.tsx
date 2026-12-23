import { createFileRoute } from "@tanstack/react-router";
import { activityQuery } from "~/features/activity/components/activity-query";
import { ActivityPage } from "~/features/activity/components/ActivityPage";

export const Route = createFileRoute("/_app/activity")({
  loader: ({ context }) =>
    context.queryClient.ensureInfiniteQueryData(activityQuery(context.trpc)),
  head: () => ({ meta: [{ title: "Activity · Soroi Split" }] }),
  component: ActivityPage,
});
