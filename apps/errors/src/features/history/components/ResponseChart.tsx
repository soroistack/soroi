import type { SeriesSlot } from "~/features/history/series";
import { clock } from "~/features/time/format";

const WIDTH = 960;
const HEIGHT = 160;

function niceMax(value: number) {
  const steps = [100, 200, 250, 500, 1000, 2000, 2500, 5000, 10_000];
  return steps.find((step) => step >= value) ?? Math.ceil(value / 5000) * 5000;
}

// The last 24 hours of answer times in 15-minute slots. Red ticks mark slots with failed checks.
export function ResponseChart({
  series,
  slowMs,
  zone,
}: {
  series: SeriesSlot[];
  slowMs: number;
  zone: string;
}) {
  const values = series.flatMap((slot) => (slot.ms === null ? [] : [slot.ms]));
  const max = niceMax(Math.max(100, ...values));
  const step = WIDTH / (series.length - 1);
  const y = (ms: number) => HEIGHT - (Math.min(ms, max) / max) * (HEIGHT - 8);
  const runs: { x: number; y: number }[][] = [];
  let run: { x: number; y: number }[] = [];
  series.forEach((slot, index) => {
    if (slot.ms === null) {
      if (run.length) runs.push(run);
      run = [];
    } else {
      run.push({ x: index * step, y: y(slot.ms) });
    }
  });
  if (run.length) runs.push(run);
  const line = (points: { x: number; y: number }[]) =>
    points
      .map(
        (point, i) =>
          `${i === 0 ? "M" : "L"}${point.x.toFixed(1)},${point.y.toFixed(1)}`,
      )
      .join("");
  const average = values.length
    ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)
    : null;
  const slowest = values.length ? Math.max(...values) : null;
  const first = series[0]!;
  const middle = series[Math.floor(series.length / 2)]!;

  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <span className="font-medium">Response time, last 24 hours</span>
        <span className="text-fg-muted text-caption tabular-nums">
          {average === null
            ? "No answers yet"
            : `Average ${average} ms · slowest ${slowest} ms`}
        </span>
      </figcaption>
      <div className="grid grid-cols-[auto_1fr] gap-x-3">
        <div className="text-fg-subtle text-2xs flex h-40 flex-col justify-between text-right tabular-nums">
          <span>{max} ms</span>
          <span>{max / 2} ms</span>
          <span>0</span>
        </div>
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          preserveAspectRatio="none"
          className="h-40 w-full overflow-visible"
          role="img"
          aria-label={
            average === null
              ? "No answers in the last 24 hours"
              : `Average ${average} ms in the last 24 hours`
          }
        >
          <line
            x1="0"
            x2={WIDTH}
            y1={HEIGHT / 2 + 4}
            y2={HEIGHT / 2 + 4}
            stroke="var(--grid-line)"
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1="0"
            x2={WIDTH}
            y1={HEIGHT}
            y2={HEIGHT}
            stroke="var(--line-strong)"
            vectorEffect="non-scaling-stroke"
          />
          {slowMs < max ? (
            <line
              x1="0"
              x2={WIDTH}
              y1={y(slowMs)}
              y2={y(slowMs)}
              stroke="var(--state-warn)"
              strokeDasharray="4 4"
              strokeOpacity="0.6"
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
          {runs.map((points) => (
            <g key={points[0]!.x}>
              <path
                d={`${line(points)}L${points.at(-1)!.x.toFixed(1)},${HEIGHT}L${points[0]!.x.toFixed(1)},${HEIGHT}Z`}
                fill="var(--accent)"
                fillOpacity="0.1"
              />
              <path
                d={line(points)}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="1.75"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          ))}
          {series.map((slot, index) =>
            slot.failed > 0 ? (
              <rect
                key={slot.start.getTime()}
                x={index * step - step / 2}
                y={HEIGHT - 6}
                width={step}
                height="6"
                fill="var(--state-down)"
              />
            ) : null,
          )}
        </svg>
        <span />
        <div className="text-fg-subtle text-2xs mt-1.5 flex justify-between tabular-nums">
          <span>{clock(first.start, zone)}</span>
          <span>{clock(middle.start, zone)}</span>
          <span>Now</span>
        </div>
      </div>
      {slowMs < max ? (
        <p className="text-fg-subtle text-2xs">
          The dashed line is the slow limit ({slowMs} ms). Red marks show failed
          checks.
        </p>
      ) : null}
    </figure>
  );
}
