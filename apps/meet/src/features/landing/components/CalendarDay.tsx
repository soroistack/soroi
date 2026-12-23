import type { CSSProperties } from "react";
import { TZDate } from "@date-fns/tz";
import { buttonVariants, cn } from "@soroi/ui";
import { clock } from "~/features/time/format";

const HOURS = [0, 1, 2, 3];

// The evening of the planned meeting in Soroi Calendar, with the event and its Join button.
export function CalendarDay({
  title,
  startsAt,
  endsAt,
  zone,
}: {
  title: string;
  startsAt: Date;
  endsAt: Date;
  zone: string;
}) {
  const start = new TZDate(startsAt, zone);
  const first = Math.min(Math.max(start.getHours() - 1, 0), 20);
  return (
    <div className="rounded-panel bg-canvas overflow-hidden px-1 py-3">
      <div className="meet-day">
        {HOURS.map((hour) => (
          <span
            key={hour}
            className="meet-hour text-fg-subtle text-caption tabular-nums"
            style={{ top: `calc(${hour} * var(--hour))` }}
          >
            {String(first + hour).padStart(2, "0")}:00
          </span>
        ))}
        <div
          className="meet-event rounded-control flex items-start gap-3 px-3 py-1"
          style={
            {
              "--from": start.getHours() + start.getMinutes() / 60 - first,
              "--long": (endsAt.getTime() - startsAt.getTime()) / 3_600_000,
            } as CSSProperties
          }
        >
          <span className="min-w-0 truncate text-sm leading-6 font-semibold">
            {title}
          </span>
          <span className="text-fg-muted text-caption shrink-0 leading-6 tabular-nums max-sm:hidden">
            {clock(startsAt, zone)} to {clock(endsAt, zone)}
          </span>
          <span
            className={cn(
              buttonVariants({ variant: "primary", size: "sm" }),
              "ml-auto h-6",
            )}
          >
            Join
          </span>
        </div>
      </div>
    </div>
  );
}
