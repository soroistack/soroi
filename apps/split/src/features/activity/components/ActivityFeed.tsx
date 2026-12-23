import { Button } from "@soroi/ui";
import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { History } from "lucide-react";
import { activityQuery } from "~/features/activity/components/activity-query";
import { ActivityItem } from "~/features/activity/components/ActivityItem";
import { useTRPC } from "~/platform/trpc-client";

// Other members change things too, so the log asks for news every few seconds.
const POLL_MS = 10_000;

export function ActivityFeed({
  groupId,
  onOpenEntry,
}: {
  groupId?: string;
  onOpenEntry?: (entryId: string) => void;
}) {
  const trpc = useTRPC();
  const feed = useSuspenseInfiniteQuery({
    ...activityQuery(trpc, groupId),
    refetchInterval: POLL_MS,
  });
  const items = feed.data.pages.flatMap((page) => page.items);

  if (!items.length)
    return (
      <div className="border-line rounded-panel flex flex-col items-center gap-3 border border-dashed px-6 py-14 text-center">
        <History className="text-fg-subtle size-8" />
        <p className="text-fg-muted max-w-sm">
          Nothing has happened here yet. Every change shows up in this log.
        </p>
      </div>
    );

  return (
    <div className="flex flex-col gap-3">
      <ul className="border-line rounded-panel divide-line bg-surface divide-y overflow-hidden border">
        {items.map((item) => (
          <li key={item.id}>
            <ActivityItem
              item={item}
              showGroup={!groupId}
              onOpenEntry={onOpenEntry}
            />
          </li>
        ))}
      </ul>
      {feed.hasNextPage ? (
        <Button
          className="self-center"
          loading={feed.isFetchingNextPage}
          onClick={() => void feed.fetchNextPage()}
        >
          Show older
        </Button>
      ) : null}
    </div>
  );
}
