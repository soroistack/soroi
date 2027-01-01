import type { CompareSeries } from "~/features/stats/components/CompareChart";
import type { ChartMode } from "~/features/stats/stats";
import { formatCount, formatDay } from "~/ui/format-number";
import { niceMax } from "~/ui/nice-max";

const W = 600;
const H = 200;

function pathOf(values: number[], max: number) {
  const step = values.length > 1 ? W / (values.length - 1) : W;
  return values
    .map((v, i) => `${i ? "L" : "M"}${i * step},${H - (v / max) * H}`)
    .join("");
}

// The lines of the comparison chart with their axes.
export function ComparePlot({
  series,
  days,
  mode,
  colorOf,
  focused,
  onFocus,
  height = "h-56",
}: {
  series: CompareSeries[];
  days: string[];
  mode: ChartMode;
  colorOf: (id: string) => string;
  focused: string | null;
  onFocus: (id: string | null) => void;
  height?: string;
}) {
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
    <div className="flex flex-col gap-2">
      <div className={`relative pl-10 ${height}`}>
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
          onMouseLeave={() => onFocus(null)}
        >
          {ordered.map(({ row, values }) => {
            const d = pathOf(values, max);
            const dim = focused !== null && focused !== row.id;
            return (
              <g key={row.id} onMouseEnter={() => onFocus(row.id)}>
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
  );
}
