import { buttonVariants, cn } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, getRouteApi } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { CalendarCampaignRow } from "~/features/calendar/components/CalendarCampaignRow";
import { CalendarPostsRow } from "~/features/calendar/components/CalendarPostsRow";
import { shiftMonth } from "~/features/calendar/month-search";
import { dayOfMonth, isWeekend } from "~/features/clock/days";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/calendar");

export function CalendarPage() {
  const trpc = useTRPC();
  const { month } = route.useSearch();
  const { data } = useSuspenseQuery(
    trpc.calendar.month.queryOptions({ month }),
  );
  const title = new Date(`${data.month}-15T12:00:00Z`).toLocaleDateString(
    "en-GB",
    { month: "long", year: "numeric", timeZone: "UTC" },
  );
  const columns = `minmax(9rem, 13rem) repeat(${data.days.length}, minmax(0, 1fr))`;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-title font-medium tracking-tight">
          {title}
        </h1>
        <div className="flex items-center gap-1">
          <Link
            to="/calendar"
            search={{ month: shiftMonth(data.month, -1) }}
            aria-label="Month before"
            className={buttonVariants({ size: "sm", variant: "ghost" })}
          >
            <ChevronLeft />
          </Link>
          <Link
            to="/calendar"
            search={{}}
            className={buttonVariants({ size: "sm", variant: "ghost" })}
          >
            This month
          </Link>
          <Link
            to="/calendar"
            search={{ month: shiftMonth(data.month, 1) }}
            aria-label="Month after"
            className={buttonVariants({ size: "sm", variant: "ghost" })}
          >
            <ChevronRight />
          </Link>
        </div>
      </div>
      <div className="rounded-panel bg-surface overflow-x-auto px-5 py-4">
        <div
          className="grid min-w-3xl"
          style={{ gridTemplateColumns: columns }}
        >
          <span />
          {data.days.map((day) => (
            <span
              key={day}
              className={cn(
                "text-caption pb-2 text-center tabular-nums",
                day === data.today
                  ? "text-accent font-semibold"
                  : isWeekend(day)
                    ? "text-fg-subtle/60"
                    : "text-fg-subtle",
              )}
            >
              {dayOfMonth(day)}
            </span>
          ))}
          {data.posts.length > 0 ? <CalendarPostsRow data={data} /> : null}
          {data.campaigns.map((campaign) => (
            <CalendarCampaignRow
              key={`${campaign.accountId}:${campaign.id}`}
              campaign={campaign}
              data={data}
            />
          ))}
        </div>
        {data.campaigns.length === 0 ? (
          <p className="text-fg-muted py-6 text-center text-sm">
            No campaign ran this month.
          </p>
        ) : null}
      </div>
      <p className="text-fg-subtle text-caption flex flex-wrap gap-x-5 gap-y-1">
        <span>Darker days spent more</span>
        <span>Faint days are still to come</span>
        <span className="flex items-center gap-1.5">
          <span className="bg-fg size-2 rounded-full" />A change
        </span>
        <span className="flex items-center gap-1.5">
          <span className="bg-meta size-2 rounded-full" />
          Facebook post
        </span>
        <span className="flex items-center gap-1.5">
          <span className="bg-instagram size-2 rounded-full" />
          Instagram post
        </span>
      </p>
    </>
  );
}
