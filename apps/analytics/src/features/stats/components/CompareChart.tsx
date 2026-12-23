import type { ChartMode, OverviewRow } from "~/features/stats/stats";
import { useState } from "react";
import { CompareLegend } from "~/features/stats/components/CompareLegend";
import { ComparePlot } from "~/features/stats/components/ComparePlot";
import { indexSeries } from "~/features/stats/stats";
import { Link } from "~/ui/Link";
import { panel } from "~/ui/panel";

const SERIES_COLORS = 8;

export interface CompareSeries {
  row: OverviewRow;
  values: number[];
}

export function seriesColor(index: number) {
  return `var(--series-${(index % SERIES_COLORS) + 1})`;
}

// One line per app. Growth mode puts every app on its own average, so small apps do not lie flat.
export function CompareChart({
  rows,
  days,
  mode,
  colorOf,
  modeHref,
}: {
  rows: OverviewRow[];
  days: string[];
  mode: ChartMode;
  colorOf: (id: string) => string;
  modeHref: (mode: ChartMode) => string;
}) {
  const [focused, setFocused] = useState<string | null>(null);
  const series = rows
    .filter((row) => row.current + row.previous > 0)
    .map((row) => ({
      row,
      values: mode === "growth" ? indexSeries(row.daily) : row.daily,
    }));

  return (
    <section className={`${panel} flex flex-col gap-4 p-4 sm:p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-sm font-semibold">Compare apps</h2>
          <p className="text-fg-subtle text-xs">
            {mode === "growth"
              ? "Each app against its own 14-day average. 100% is a normal day."
              : "Visitors per day, last 14 days"}
          </p>
        </div>
        <nav
          aria-label="Chart"
          className="rounded-control border-line bg-surface flex border p-0.5"
        >
          {(["visitors", "growth"] as const).map((m) => (
            <Link
              key={m}
              href={modeHref(m)}
              aria-current={m === mode ? "page" : undefined}
              className={`rounded-chip flex h-7 items-center px-3 text-sm transition-colors ${m === mode ? "bg-raised text-fg font-medium" : "text-fg-muted hover:text-fg"}`}
            >
              {m === "growth" ? "Growth" : "Visitors"}
            </Link>
          ))}
        </nav>
      </div>

      <ComparePlot
        series={series}
        days={days}
        mode={mode}
        colorOf={colorOf}
        focused={focused}
        onFocus={setFocused}
      />

      {series.length === 0 ? (
        <p className="text-fg-subtle py-2 text-center text-sm">
          No visits in the last 14 days.
        </p>
      ) : (
        <CompareLegend
          series={series}
          mode={mode}
          colorOf={colorOf}
          focused={focused}
          onFocus={setFocused}
        />
      )}
    </section>
  );
}
