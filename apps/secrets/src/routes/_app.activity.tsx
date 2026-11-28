import { createFileRoute } from "@tanstack/react-router";
import { ActivityPage } from "~/features/activity/components/ActivityPage";

export const Route = createFileRoute("/_app/activity")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.activity.list.queryOptions({}),
    ),
  head: () => ({ meta: [{ title: "Activity · Soroi Secrets" }] }),
  component: ActivityPage,
});
