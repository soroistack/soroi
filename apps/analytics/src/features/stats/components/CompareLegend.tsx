import type { CompareSeries } from "~/features/stats/components/CompareChart";
import type { ChartMode } from "~/features/stats/stats";
import { Delta } from "~/ui/Delta";
import { formatCount } from "~/ui/format-number";

// The apps of the comparison chart. Pointing at one brings its line out.
export function CompareLegend({
  series,
  mode,
  colorOf,
  focused,
  onFocus,
}: {
  series: CompareSeries[];
  mode: ChartMode;
  colorOf: (id: string) => string;
  focused: string | null;
  onFocus: (id: string | null) => void;
}) {
  return (
    <ul
      className="grid gap-x-4 gap-y-1 sm:grid-cols-2 lg:grid-cols-3"
      onMouseLeave={() => onFocus(null)}
    >
      {series.map(({ row }) => (
        <li key={row.id}>
          <button
            type="button"
            aria-pressed={focused === row.id}
            onMouseEnter={() => onFocus(row.id)}
            onFocus={() => onFocus(row.id)}
            onBlur={() => onFocus(null)}
            onClick={() => onFocus(focused === row.id ? null : row.id)}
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
  );
}
