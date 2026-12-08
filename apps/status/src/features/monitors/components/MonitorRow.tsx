import type { MonitorSummary } from "~/features/monitors/server/service";
import { cn } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { DayBars } from "~/features/history/components/DayBars";
import { formatUptime } from "~/features/history/days";
import { STATE_TEXT } from "~/features/monitors/components/state-colors";
import { StateDot } from "~/features/monitors/components/StateMark";
import { STATE_LABELS } from "~/features/monitors/states";

function host(url: string) {
  try {
    const parsed = new URL(url);
    return `${parsed.host}${parsed.pathname === "/" ? "" : parsed.pathname}`;
  } catch {
    return url;
  }
}

export function MonitorRow({ item }: { item: MonitorSummary }) {
  const shown = item.paused ? "unknown" : item.state;
  const problem =
    item.lastError && !item.paused && item.checkState !== "operational"
      ? item.lastError
      : null;
  return (
    <li>
      <Link
        to="/monitors/$monitorId"
        params={{ monitorId: item.id }}
        className="rounded-control hover:bg-raised/60 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 px-4 py-3.5 transition-colors md:grid-cols-[auto_minmax(0,1fr)_16rem_5.5rem]"
      >
        <StateDot state={shown} />
        <span className="flex min-w-0 flex-col">
          <span className="flex min-w-0 items-baseline gap-2.5">
            <span className="truncate font-medium">{item.name}</span>
            {shown !== "operational" ? (
              <span
                className={cn(
                  "text-caption shrink-0 font-medium",
                  STATE_TEXT[shown],
                )}
              >
                {item.paused ? "Paused" : STATE_LABELS[shown]}
              </span>
            ) : null}
          </span>
          <span className="text-fg-subtle text-caption truncate">
            {problem ?? host(item.url)}
          </span>
        </span>
        <div className="max-md:col-span-3 max-md:row-start-2">
          <DayBars bars={item.bars.slice(-30)} size="sm" />
        </div>
        <span className="text-caption flex flex-col items-end tabular-nums max-md:col-start-3 max-md:row-start-1">
          <span className="font-medium">{formatUptime(item.uptime)}</span>
          <span className="text-fg-subtle">
            {item.averageMs !== null ? `${item.averageMs} ms` : "30 days"}
          </span>
        </span>
      </Link>
    </li>
  );
}
