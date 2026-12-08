import type { CalendarData } from "~/platform/router-types";
import { cn } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { changeText } from "~/features/changes/change-text";
import { shortDay } from "~/features/clock/short-day";
import { formatMoney } from "~/features/money/money";
import { PlatformMark } from "~/features/platforms/components/PlatformMark";

// One campaign across the month. A solid day spent money, darker for more. A faint day is still
// to come. A dot is a change made that day.
export function CalendarCampaignRow({
  campaign,
  data,
}: {
  campaign: CalendarData["campaigns"][number];
  data: CalendarData;
}) {
  const top = Math.max(...Object.values(campaign.spend), 1);
  const planned = (day: string) =>
    day > data.today &&
    campaign.status === "active" &&
    campaign.startDay <= day &&
    (campaign.endDay === null || day <= campaign.endDay);
  const filled = (day: string | undefined) =>
    day !== undefined && (campaign.spend[day] !== undefined || planned(day));
  const fill = campaign.platform === "google" ? "bg-google" : "bg-meta";
  return (
    <>
      <Link
        to="/c/$accountId/$campaignId"
        params={{ accountId: campaign.accountId, campaignId: campaign.id }}
        className="hover:text-accent flex min-w-0 items-center gap-2 py-1.5 pr-3 text-sm"
      >
        <PlatformMark platform={campaign.platform} />
        <span className="truncate">{campaign.name}</span>
      </Link>
      {data.days.map((day, i) => {
        const spend = campaign.spend[day];
        const changes = campaign.changes.filter((row) => row.day === day);
        const on = filled(day);
        const title = [
          shortDay(day),
          spend !== undefined ? formatMoney(spend, data.currency) : null,
          ...changes.map((row) =>
            changeText(row.before, row.after, data.currency),
          ),
        ]
          .filter(Boolean)
          .join("\n");
        return (
          <div
            key={day}
            title={title}
            className="relative flex items-center py-1.5"
          >
            {on ? (
              <div
                className={cn(
                  "h-4 w-full",
                  fill,
                  !filled(data.days[i - 1]) && "ml-px rounded-l-full",
                  !filled(data.days[i + 1]) && "mr-px rounded-r-full",
                )}
                style={{
                  opacity:
                    spend === undefined ? 0.18 : 0.35 + 0.65 * (spend / top),
                }}
              />
            ) : null}
            {changes.length > 0 ? (
              <span className="bg-fg ring-surface absolute left-1/2 size-2 -translate-x-1/2 rounded-full ring-2" />
            ) : null}
          </div>
        );
      })}
    </>
  );
}
