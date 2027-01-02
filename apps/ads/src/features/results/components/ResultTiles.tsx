import type { Range } from "~/features/clock/range";
import type { ResultTile } from "~/features/results/result-tile";
import type { ResultsData } from "~/platform/router-types";
import { formatCount, formatMoney } from "~/features/money/money";
import { ResultChange } from "~/features/results/components/ResultChange";
import { Sparkline } from "~/features/results/components/Sparkline";
import { resultWords } from "~/features/results/result-words";

// The numbers that say how the ads do: results first, then their price, clicks and spend.
export function ResultTiles({
  data,
  range,
}: {
  data: ResultsData;
  range: Range;
}) {
  const words = resultWords(data.resultName);
  const { current, previous, currency, days } = data;
  const per = (row: { spend: number; results: number }) =>
    row.results > 0 ? Math.round(row.spend / row.results) : null;
  const tiles: ResultTile[] = [
    {
      label: words.Many,
      value: formatCount(current.results),
      now: current.results,
      before: previous?.results ?? null,
      moreIsBetter: true,
      series: days.map((day) => day.results),
    },
    {
      label: `Per ${words.one}`,
      value:
        per(current) === null ? "-" : formatMoney(per(current) ?? 0, currency),
      now: per(current),
      before: previous ? per(previous) : null,
      moreIsBetter: false,
      series: days.map(per),
    },
    {
      label: "Clicks",
      value: formatCount(current.clicks),
      now: current.clicks,
      before: previous?.clicks ?? null,
      moreIsBetter: true,
      series: days.map((day) => day.clicks),
    },
    {
      label: "Spent",
      value: formatMoney(current.spend, currency),
      now: current.spend,
      before: previous?.spend ?? null,
      moreIsBetter: null,
      series: days.map((day) => day.spend),
    },
  ];
  return (
    <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map((tile, i) => (
        <li
          key={tile.label}
          className="rounded-panel bg-surface flex flex-col gap-3 p-4"
        >
          <div className="flex flex-col gap-0.5">
            <p className="text-fg-subtle text-sm">{tile.label}</p>
            <p className="text-2xl font-medium tabular-nums">{tile.value}</p>
            <ResultChange tile={tile} range={range} />
          </div>
          {days.length > 1 ? (
            <Sparkline
              values={tile.series}
              tone={i === 0 ? "accent" : "muted"}
            />
          ) : null}
        </li>
      ))}
    </ul>
  );
}
