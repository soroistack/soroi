import { useId } from "react";
import { formatCount, formatDay } from "~/ui/format-number";
import { niceMax } from "~/ui/nice-max";

const W = 600;
const H = 180;

function pathOf(values: number[], max: number) {
  const step = values.length > 1 ? W / (values.length - 1) : W;
  return values
    .map((v, i) => `${i ? "L" : "M"}${i * step},${H - (v / max) * H}`)
    .join("");
}

// Visitors as the main series, pageviews as a thin second line. Labels are HTML, so the SVG can stretch.
export function TrendChart({
  days,
  primary,
  secondary,
}: {
  days: string[];
  primary: number[];
  secondary: number[];
}) {
  const id = useId();
  const max = niceMax(Math.max(...primary, ...secondary, 0));
  const ticks = [1, 0.75, 0.5, 0.25, 0];
  const line = pathOf(primary, max);
  const labelDays = [days[0], days[Math.floor(days.length / 2)], days.at(-1)];
  return (
    <div className="flex flex-col gap-2">
      <div className="relative h-48 pl-10">
        {ticks.map((t) => (
          <div
            key={t}
            className="border-line absolute right-0 left-10 border-t"
            style={{ top: `${(1 - t) * 100}%` }}
          >
            <span className="text-2xs text-fg-subtle absolute -top-2 -left-10 w-8 text-right font-mono tabular-nums">
              {formatCount(Math.round(max * t))}
            </span>
          </div>
        ))}
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="relative h-full w-full overflow-visible"
          role="img"
          aria-label="Visitors and pageviews per day"
        >
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--accent)" stopOpacity="0.22" />
              <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${line}L${W},${H}L0,${H}Z`} fill={`url(#${id})`} />
          <path
            d={pathOf(secondary, max)}
            fill="none"
            className="stroke-mist"
            strokeWidth="1.5"
            strokeDasharray="4 4"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={line}
            fill="none"
            className="stroke-accent"
            strokeWidth="1.5"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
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
