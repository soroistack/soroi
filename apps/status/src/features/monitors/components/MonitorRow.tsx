import type { MonitorSummary } from "~/features/monitors/server/service";
import { Link } from "@tanstack/react-router";
import { DayBars } from "~/features/history/components/DayBars";
import { formatUptime } from "~/features/history/days";
import { StateMark } from "~/features/monitors/components/StateMark";

function host(url: string) {
  try {
    const parsed = new URL(url);
    return `${parsed.host}${parsed.pathname === "/" ? "" : parsed.pathname}`;
  } catch {
    return url;
  }
}

export function MonitorRow({ item }: { item: MonitorSummary }) {
  return (
    <li>
      <Link
        to="/monitors/$monitorId"
        params={{ monitorId: item.id }}
        className="rounded-panel bg-surface/70 hover:bg-surface grid gap-x-6 gap-y-3 px-5 py-4 transition-colors md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]"
      >
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex min-w-0 items-baseline justify-between gap-4">
            <span className="truncate font-medium">{item.name}</span>
            <StateMark
              state={item.state}
              paused={item.paused}
              className="shrink-0 md:hidden"
            />
          </div>
          <span className="text-fg-subtle text-caption truncate font-mono">
            {host(item.url)}
          </span>
          {item.lastError &&
          !item.paused &&
          item.checkState !== "operational" ? (
            <span className="text-fg-muted text-caption truncate">
              {item.lastError}
            </span>
          ) : null}
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <div className="text-caption flex items-center justify-between gap-4">
            <StateMark
              state={item.state}
              paused={item.paused}
              className="max-md:hidden"
            />
            <span className="text-fg-muted tabular-nums">
              {formatUptime(item.uptime)}
              <span className="text-fg-subtle"> 30 days</span>
              {item.averageMs !== null ? (
                <>
                  <span className="text-fg-subtle"> · </span>
                  {item.averageMs} ms
                </>
              ) : null}
            </span>
          </div>
          <DayBars bars={item.bars.slice(-30)} size="sm" />
        </div>
      </Link>
    </li>
  );
}
