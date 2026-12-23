import type { ActivityItemData } from "~/features/activity/activity-data";
import { Avatar } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { Bot } from "lucide-react";

// Local time: the server renders its own zone, so the text may change once the page loads.
function timeText(at: Date) {
  return at.toLocaleString("en", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function ActivityItem({
  item,
  showGroup,
  onOpenEntry,
}: {
  item: ActivityItemData;
  showGroup: boolean;
  onOpenEntry?: (entryId: string) => void;
}) {
  const canOpen = Boolean(onOpenEntry && item.entryId);
  const body = (
    <>
      <Avatar name={item.actorName} email={null} className="mt-0.5" />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-sm">
          <span className="font-medium">
            {item.isYou ? "You" : item.actorName}
          </span>
          {item.via ? (
            <span className="text-fg-subtle bg-raised rounded-chip text-2xs mx-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 align-middle">
              <Bot className="size-3" />
              via {item.via}
            </span>
          ) : null}{" "}
          {item.text}
        </span>
        {item.changes.length ? (
          <ul className="text-fg-muted text-caption flex flex-col">
            {item.changes.map((line) => (
              <li key={line} className="tabular-nums">
                {line}
              </li>
            ))}
          </ul>
        ) : null}
        <span className="text-fg-subtle text-caption flex flex-wrap items-center gap-x-2">
          <time
            dateTime={item.createdAt.toISOString()}
            suppressHydrationWarning
          >
            {timeText(item.createdAt)}
          </time>
          {showGroup ? (
            <Link
              to="/g/$groupId"
              params={{ groupId: item.groupId }}
              className="hover:text-fg underline-offset-2 hover:underline"
            >
              {item.groupName}
            </Link>
          ) : null}
        </span>
      </span>
    </>
  );

  return canOpen ? (
    <button
      type="button"
      onClick={() => onOpenEntry!(item.entryId!)}
      className="hover:bg-raised/60 flex w-full cursor-pointer gap-3 px-4 py-3 text-left transition-colors"
    >
      {body}
    </button>
  ) : (
    <div className="flex gap-3 px-4 py-3">{body}</div>
  );
}
