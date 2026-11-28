import { useSuspenseQuery } from "@tanstack/react-query";
import { ActivityList } from "~/features/activity/components/ActivityList";
import { useTRPC } from "~/platform/trpc-client";
import { PageHeader } from "~/ui/PageHeader";

export function ActivityPage() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.activity.list.queryOptions({}));
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-8 sm:px-8">
      <PageHeader
        title="Activity"
        description="Every reveal, copy, export, change and access change in the workspace. The last 200 events."
      />
      <ActivityList rows={data.rows} now={data.now} />
    </main>
  );
}
