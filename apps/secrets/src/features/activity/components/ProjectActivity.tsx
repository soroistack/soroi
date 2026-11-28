import { useSuspenseQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { ActivityList } from "~/features/activity/components/ActivityList";
import { useTRPC } from "~/platform/trpc-client";

export function ProjectActivity() {
  const trpc = useTRPC();
  const { projectId } = useParams({ from: "/_app/p/$projectId/activity" });
  const { data } = useSuspenseQuery(
    trpc.activity.list.queryOptions({ projectId }),
  );
  return <ActivityList rows={data.rows} now={data.now} showProject={false} />;
}
