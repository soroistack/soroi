import { useQuery } from "@tanstack/react-query";
import { useNow } from "~/features/databases/components/use-now";
import { useT } from "~/features/i18n/use-t";
import { useFormat } from "~/features/i18n/use-t";
import {
  dayLabels,
  midnightFractions,
  spellLabel,
  STOCK_HISTORY_DAYS,
  stockHistoryLine,
  timelineSegments,
  untrackedFraction,
} from "~/features/servers/stock-history-view";
import { STOCK_CHECK_MINUTES } from "~/features/servers/stock-wait";
import { useTRPC } from "~/platform/trpc-client";
import { Spinner } from "~/ui/Spinner";

interface StockHistoryProps {
  id: string;
  serverType: string;
  location: string;
}

const WIDTH = 1000;
const LATEST_SPELLS = 10;

function percent(fraction: number) {
  return `${(fraction * 100).toFixed(3)}%`;
}

export function StockHistory({ id, serverType, location }: StockHistoryProps) {
  const format = useFormat();
  const t = useT();
  const trpc = useTRPC();
  const now = useNow();
  // client-query: loaded on demand when the person opens the history. The toggle prefetches
  // it on intent. It refreshes as often as the job samples stock.
  const history = useQuery({
    ...trpc.servers.stockHistory.queryOptions({ serverType, location }),
    refetchInterval: STOCK_CHECK_MINUTES * 60_000,
  });

  if (history.isPending) {
    return (
      <div id={id} className="text-fg-subtle flex items-center gap-2 text-xs">
        <Spinner />
        {t("servers.stockHistory.loadingStockHistory")}
      </div>
    );
  }
  if (history.isError) {
    return (
      <p id={id} className="text-danger text-xs">
        {t("servers.stockHistory.stockHistoryIsUnavailable")}
      </p>
    );
  }

  const data = history.data;
  const untracked = untrackedFraction(data.trackedSince, now);
  const latest = data.spells.slice(0, LATEST_SPELLS);

  return (
    <div id={id} className="flex flex-col gap-3">
      <p className="text-fg-muted text-sm">
        {stockHistoryLine(t, format, data, now)}
      </p>
      <div>
        <div className="overflow-hidden rounded-full">
          <svg
            viewBox={`0 0 ${WIDTH} 12`}
            preserveAspectRatio="none"
            role="img"
            aria-label={t("servers.stockHistory.label", {
              days: STOCK_HISTORY_DAYS,
            })}
            className="block h-3 w-full"
          >
            <rect
              x={0}
              width={untracked * WIDTH}
              height={12}
              className="fill-raised opacity-40"
            />
            <rect
              x={untracked * WIDTH}
              width={(1 - untracked) * WIDTH}
              height={12}
              className="fill-raised"
            />
            {timelineSegments(data.spells, now).map((segment) => (
              <rect
                key={segment.start}
                x={segment.start * WIDTH}
                width={(segment.end - segment.start) * WIDTH}
                height={12}
                className="fill-ion"
              />
            ))}
            {midnightFractions(now).map((fraction) => (
              <line
                key={fraction}
                x1={fraction * WIDTH}
                x2={fraction * WIDTH}
                y1={0}
                y2={12}
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
                className="stroke-canvas"
              />
            ))}
          </svg>
        </div>
        <div aria-hidden className="relative mt-1 h-4">
          {dayLabels(now, t.locale).map((day) => (
            <span
              key={day.at}
              className="text-fg-subtle absolute -translate-x-1/2 font-mono text-xs"
              style={{ left: percent(day.at) }}
            >
              {day.label}
            </span>
          ))}
        </div>
      </div>
      {latest.length > 0 ? (
        <div className="flex flex-col gap-1">
          <span className="text-fg-subtle text-xs">
            {t("servers.stockHistory.latestInStockUtc")}
          </span>
          <ul className="text-fg-muted flex flex-col gap-0.5 font-mono text-xs">
            {latest.map((spell) => (
              <li
                key={spell.startedAt.toISOString()}
                className={spell.endedAt ? undefined : "text-ion"}
              >
                {spellLabel(t, format, spell, now)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
