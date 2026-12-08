import type { CampaignDetailData } from "~/platform/router-types";
import { cn } from "@soroi/ui";
import { formatMoney } from "~/features/money/money";

// Spend per day for the last 30 days. Today is still running, so its bar is faint.
export function SpendChart({ data }: { data: CampaignDetailData }) {
  const top = Math.max(...data.days.map((day) => day.spend), 1);
  const label = (day: string) =>
    new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  return (
    <figure className="flex flex-col gap-2">
      <div
        className="flex h-28 items-end gap-1"
        role="img"
        aria-label="Spend per day, last 30 days"
      >
        {data.days.map((day) => (
          <div
            key={day.day}
            title={`${label(day.day)}: ${formatMoney(day.spend, data.currency)}, ${day.results} results`}
            className="flex h-full flex-1 items-end"
          >
            <div
              className={cn(
                "bg-accent/80 w-full rounded-t-sm",
                day.day === data.today && "opacity-40",
                day.spend === 0 && "bg-fg-subtle/30",
              )}
              style={{
                height: day.spend === 0 ? "2px" : `${(day.spend / top) * 100}%`,
              }}
            />
          </div>
        ))}
      </div>
      <figcaption className="text-fg-subtle text-caption flex justify-between">
        <span>{label(data.days[0]?.day ?? data.today)}</span>
        <span>Today</span>
      </figcaption>
    </figure>
  );
}
