import type { EventData } from "~/features/issues/issue-types";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonVariants } from "~/ui/button-variants";
import { cn } from "~/ui/class-names";
import { formatRelative } from "~/ui/format-relative";
import { formatTime } from "~/ui/format-time";

export function EventNav({
  project,
  issueId,
  event,
  now,
}: {
  project: string;
  issueId: number;
  event: EventData;
  now: Date;
}) {
  const params = { project, issueId: String(issueId) };
  const navClass = cn(buttonVariants({ size: "icon", variant: "ghost" }));
  return (
    <div className="rounded-control border-line bg-surface flex flex-wrap items-center gap-x-4 gap-y-2 border px-3 py-2">
      <div className="flex items-center gap-1">
        {event.newerId ? (
          <Link
            to="/p/$project/issues/$issueId"
            params={params}
            search={{ event: event.newerId }}
            className={navClass}
            aria-label="Newer event"
          >
            <ChevronLeft />
          </Link>
        ) : (
          <span className={cn(navClass, "opacity-40")}>
            <ChevronLeft />
          </span>
        )}
        {event.olderId ? (
          <Link
            to="/p/$project/issues/$issueId"
            params={params}
            search={{ event: event.olderId }}
            className={navClass}
            aria-label="Older event"
          >
            <ChevronRight />
          </Link>
        ) : (
          <span className={cn(navClass, "opacity-40")}>
            <ChevronRight />
          </span>
        )}
      </div>
      <span className="text-caption">
        {event.position === 1
          ? "Latest event"
          : `Event ${event.position}, counted from the latest`}
      </span>
      <span
        className="text-caption text-fg-subtle"
        title={formatTime(event.timestamp)}
      >
        {formatRelative(event.timestamp, now)}
      </span>
      <span className="text-caption text-fg-subtle ml-auto flex flex-wrap gap-x-3 font-mono">
        {event.release ? <span>{event.release}</span> : null}
        {event.environment ? <span>{event.environment}</span> : null}
        {event.sdk ? <span>{event.sdk}</span> : null}
        <span>{event.id.slice(0, 12)}</span>
      </span>
    </div>
  );
}
