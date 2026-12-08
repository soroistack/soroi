import type { DayBar } from "~/features/history/days";
import { cn } from "@soroi/ui";
import { formatUptime } from "~/features/history/days";
import { STATE_BG } from "~/features/monitors/components/state-colors";
import { dayLabel } from "~/features/time/format";

const DAY_TEXT: Record<DayBar["state"], string> = {
  none: "No data",
  operational: "No downtime",
  degraded: "Slow answers",
  down: "Downtime",
  maintenance: "Maintenance",
};

// 90 days on wide screens, the last 30 on phones. A hover shows the day and its uptime.
export function DayBars({
  bars,
  size = "md",
  labels = false,
}: {
  bars: DayBar[];
  size?: "sm" | "md";
  labels?: boolean;
}) {
  const phoneFrom = bars.length - 30;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div
        className={cn(
          "flex items-stretch gap-px sm:gap-0.5",
          size === "sm" ? "h-6" : "h-9",
        )}
        role="img"
        aria-label={`${bars.filter((bar) => bar.state === "down").length} days with downtime in the last ${bars.length} days`}
      >
        {bars.map((bar, index) => (
          <span
            key={bar.day}
            className={cn(
              "group relative flex-1",
              index < phoneFrom && "max-sm:hidden",
            )}
          >
            <span
              className={cn(
                "block h-full rounded-xs transition-opacity group-hover:opacity-70",
                STATE_BG[bar.state],
              )}
            />
            <span
              className={cn(
                "rounded-control bg-surface shadow-menu pointer-events-none absolute bottom-full z-10 mb-2 hidden w-max flex-col px-3 py-2 text-left group-hover:flex",
                index > bars.length / 2 ? "right-0" : "left-0",
              )}
            >
              <span className="text-caption font-medium">
                {dayLabel(bar.day)}
              </span>
              <span className="text-fg-muted text-caption">
                {DAY_TEXT[bar.state]}
                {bar.uptime !== null ? `, ${formatUptime(bar.uptime)} up` : ""}
              </span>
            </span>
          </span>
        ))}
      </div>
      {labels ? (
        <div className="text-fg-subtle text-2xs flex justify-between">
          <span className="max-sm:hidden">{bars.length} days ago</span>
          <span className="sm:hidden">30 days ago</span>
          <span>Today</span>
        </div>
      ) : null}
    </div>
  );
}
