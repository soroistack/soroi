import { createFileRoute } from "@tanstack/react-router";
import { activityQuery } from "~/features/activity/activity-query";
import { ActivityPage } from "~/features/activity/components/ActivityPage";

export const Route = createFileRoute("/personal/activity")({
  loader: ({ context }) =>
    context.queryClient.ensureInfiniteQueryData(
      activityQuery(context.trpc.personal),
    ),
  head: () => ({ meta: [{ title: "Personal activity · Soroi Chat" }] }),
  component: ActivityPage,
});
