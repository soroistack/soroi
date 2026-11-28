import type { ChartMode, OverviewRow } from "~/features/stats/stats";
import { useState } from "react";
import { indexSeries } from "~/features/stats/stats";
import { Delta } from "~/ui/Delta";
import { formatCount, formatDay } from "~/ui/format-number";
import { Link } from "~/ui/Link";
import { niceMax } from "~/ui/nice-max";
import { panel } from "~/ui/panel";

const W = 600;
const H = 200;
const SERIES_COLORS = 8;

export function seriesColor(index: number) {
  return `var(--series-${(index % SERIES_COLORS) + 1})`;
}

function pathOf(values: number[], max: number) {
  const step = values.length > 1 ? W / (values.length - 1) : W;
  return values
    .map((v, i) => `${i ? "L" : "M"}${i * step},${H - (v / max) * H}`)
    .join("");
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
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values)));
  const ticks = [1, 0.75, 0.5, 0.25, 0];
  const label = (value: number) =>
    mode === "growth"
      ? `${Math.round(value)}%`
      : formatCount(Math.round(value));
  const labelDays = [days[0], days[Math.floor(days.length / 2)], days.at(-1)];
  // The focused line draws last, so it sits on top.
  const ordered = [...series].sort(
    (a, b) => Number(a.row.id === focused) - Number(b.row.id === focused),
  );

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

      <div className="flex flex-col gap-2">
        <div className="relative h-56 pl-10">
          {ticks.map((t) => (
            <div
              key={t}
              className="border-line absolute right-0 left-10 border-t"
              style={{ top: `${(1 - t) * 100}%` }}
            >
              <span className="text-2xs text-fg-subtle absolute -top-2 -left-10 w-8 text-right font-mono tabular-nums">
                {label(max * t)}
              </span>
            </div>
          ))}
          {mode === "growth" && (
            <div
              aria-hidden
              className="border-fg-subtle/50 absolute right-0 left-10 border-t border-dashed"
              style={{ top: `${(1 - 100 / max) * 100}%` }}
            />
          )}
          <svg
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            className="relative h-full w-full overflow-visible"
            role="img"
            aria-label={
              mode === "growth"
                ? "Daily visitors of each app against its own average"
                : "Daily visitors of each app"
            }
            onMouseLeave={() => setFocused(null)}
          >
            {ordered.map(({ row, values }) => {
              const d = pathOf(values, max);
              const dim = focused !== null && focused !== row.id;
              return (
                <g key={row.id} onMouseEnter={() => setFocused(row.id)}>
                  <path
                    d={d}
                    fill="none"
                    stroke={colorOf(row.id)}
                    strokeWidth={focused === row.id ? 2.5 : 1.5}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                    className="transition-opacity duration-150"
                    opacity={dim ? 0.15 : 1}
                  />
                  <path
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth="12"
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              );
            })}
          </svg>
        </div>
        <div className="text-2xs text-fg-subtle flex justify-between pl-10 font-mono">
          {labelDays.map((d, i) => (
            <span key={`${d ?? ""}${i}`}>{d ? formatDay(d) : ""}</span>
          ))}
        </div>
      </div>

      {series.length === 0 ? (
        <p className="text-fg-subtle py-2 text-center text-sm">
          No visits in the last 14 days.
        </p>
      ) : (
        <ul
          className="grid gap-x-4 gap-y-1 sm:grid-cols-2 lg:grid-cols-3"
          onMouseLeave={() => setFocused(null)}
        >
          {series.map(({ row }) => (
            <li key={row.id}>
              <button
                type="button"
                aria-pressed={focused === row.id}
                onMouseEnter={() => setFocused(row.id)}
                onFocus={() => setFocused(row.id)}
                onBlur={() => setFocused(null)}
                onClick={() =>
                  setFocused((current) => (current === row.id ? null : row.id))
                }
                className={`rounded-chip hover:bg-raised/60 flex h-8 w-full cursor-pointer items-center gap-2.5 px-2 text-left text-sm transition-opacity ${focused !== null && focused !== row.id ? "opacity-45" : ""}`}
              >
                <span
                  aria-hidden
                  className="h-0.5 w-4 shrink-0 rounded-full"
                  style={{ background: colorOf(row.id) }}
                />
                <span className="min-w-0 flex-1 truncate">{row.name}</span>
                {mode === "growth" ? (
                  <Delta change={row.change} />
                ) : (
                  <span className="text-fg-muted font-mono text-xs tabular-nums">
                    {formatCount(row.current)}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
