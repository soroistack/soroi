import { PageHeader } from "@soroi/ui";
import { ActivityFeed } from "~/features/activity/components/ActivityFeed";

export function ActivityPage() {
  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-10 sm:px-6">
        <PageHeader
          title="Activity"
          description="Every change in every group of the workspace, newest first."
        />
        <ActivityFeed />
      </div>
    </div>
  );
}
