import type { MeetingSummary } from "~/features/meetings/server/service";
import { buttonVariants, cn } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { CalendarPlus, NotebookText, Pencil } from "lucide-react";
import { CopyLinkButton } from "~/features/meetings/components/CopyLinkButton";
import { calendarEventLink } from "~/features/meetings/links";
import { meetingTitle } from "~/features/meetings/meeting-input";
import { useZone } from "~/features/session/components/use-zone";
import { clock, dateTime, dayName } from "~/features/time/format";

export function MeetingRow({
  item,
  onEdit,
}: {
  item: MeetingSummary;
  onEdit: () => void;
}) {
  const zone = useZone();
  const title = meetingTitle(item);
  const when =
    item.startsAt && item.endsAt
      ? `${dayName(item.startsAt, zone)} ${clock(item.startsAt, zone)} to ${clock(item.endsAt, zone)}`
      : item.lastJoinedAt
        ? `Last used ${dateTime(item.lastJoinedAt, zone)}`
        : `Made ${dateTime(item.createdAt, zone)}`;
  return (
    <li className="rounded-control hover:bg-raised/60 grid grid-cols-1 items-center gap-x-4 gap-y-2 px-4 py-3 transition-colors sm:grid-cols-[minmax(0,1fr)_auto]">
      <div className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-baseline gap-2.5">
          <span className="truncate font-medium">{title}</span>
          {item.inCall > 0 ? (
            <span className="text-add text-caption flex shrink-0 items-center gap-1.5">
              <span aria-hidden className="bg-add size-1.5 rounded-full" />
              {item.inCall} in the call
            </span>
          ) : null}
        </span>
        <span className="text-fg-subtle text-caption truncate">
          {when} · <span className="font-mono">{item.code}</span> ·{" "}
          {item.createdByName}
        </span>
      </div>
      <div className="flex items-center gap-1 max-sm:-ml-2.5">
        <CopyLinkButton code={item.code} />
        {item.startsAt && item.endsAt ? (
          <a
            href={calendarEventLink({
              code: item.code,
              title,
              startsAt: item.startsAt,
              endsAt: item.endsAt,
            })}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
            title="Add to Soroi Calendar"
          >
            <CalendarPlus />
            <span className="max-sm:hidden">Calendar</span>
          </a>
        ) : null}
        {item.hasSummary ? (
          <Link
            to="/m/$meetingId"
            params={{ meetingId: item.id }}
            aria-label={`Summary of ${title}`}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            <NotebookText />
            <span className="max-sm:hidden">Summary</span>
          </Link>
        ) : null}
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Edit ${title}`}
          className={buttonVariants({ variant: "ghost", size: "icon" })}
        >
          <Pencil />
        </button>
        <Link
          to="/$code"
          params={{ code: item.code }}
          className={cn(
            buttonVariants({ variant: "secondary", size: "sm" }),
            "ml-1 max-sm:ml-auto",
          )}
        >
          Join
        </Link>
      </div>
    </li>
  );
}
