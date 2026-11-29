import type { ChartTone } from "./chart-tones";
import { cn } from "../theme/class-names";
import { chartTones } from "./chart-tones";

export interface LineSeries {
  label: string;
  values: readonly number[];
  tone?: ChartTone;
  // Fills the area under the line. Use it for one series only.
  area?: boolean;
  dashed?: boolean;
}

interface LineChartProps {
  // One label per value, e.g. dates. Shown in the hover tooltip.
  labels: readonly string[];
  series: readonly LineSeries[];
  // Labels spread under the chart, e.g. ["Mon", "Wed", "Fri"].
  axisLabels?: readonly string[];
  formatValue?: (value: number) => string;
  // Fixed lower bound. The default is 0, or the smallest value when it is negative.
  min?: number;
  className?: string;
}

const width = 100;
const height = 40;

// SVG in a fixed viewBox that CSS scales, so the chart renders final on the server.
export function LineChart({
  labels,
  series,
  axisLabels,
  formatValue = String,
  min: fixedMin,
  className,
}: LineChartProps) {
  const all = series.flatMap((item) => item.values);
  const min = fixedMin ?? Math.min(0, ...all);
  const max = Math.max(min + 1, ...all);
  const x = (index: number) => (labels.length < 2 ? 0 : (index / (labels.length - 1)) * width);
  const y = (value: number) => height - ((value - min) / (max - min)) * height;
  const ticks = [max, min + (max - min) / 2, min];

  return (
    <figure className={cn("flex flex-col gap-2", className)}>
      <div className="flex gap-3">
        <div className="text-fg-subtle flex h-44 w-10 shrink-0 flex-col justify-between text-right text-xs tabular-nums">
          {ticks.map((tick) => (
            <span key={tick} className="-my-2">{formatValue(Math.round(tick))}</span>
          ))}
        </div>
        <div className="relative h-44 min-w-0 flex-1">
          <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            {ticks.map((tick) => (
              <line key={tick} x1={0} x2={width} y1={y(tick)} y2={y(tick)} className="stroke-line" strokeWidth={1} vectorEffect="non-scaling-stroke" />
            ))}
            {series.map((item) => {
              const tone = chartTones[item.tone ?? "accent"];
              const points = item.values.map((value, index) => `${x(index)},${y(value)}`).join(" ");
              return (
                <g key={item.label}>
                  {item.area ? (
                    <polygon points={`0,${height} ${points} ${x(item.values.length - 1)},${height}`} className={tone.fill} opacity={0.12} />
                  ) : null}
                  <polyline
                    points={points}
                    fill="none"
                    className={tone.stroke}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeDasharray={item.dashed ? "4 4" : undefined}
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              );
            })}
          </svg>
          <div className="absolute inset-0 flex">
            {labels.map((label, index) => (
              <div key={`${label}-${index}`} className="group relative flex-1">
                <span className="bg-line-strong absolute inset-y-0 left-1/2 hidden w-px group-hover:block" />
                <div className="bg-surface border-line shadow-popup rounded-control pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 border px-2.5 py-1.5 text-xs whitespace-nowrap group-hover:block">
                  <div className="text-fg-muted">{label}</div>
                  {series.map((item) => (
                    <div key={item.label} className="flex items-center gap-1.5 tabular-nums">
                      <span className={cn("size-2 rounded-full", chartTones[item.tone ?? "accent"].bg)} />
                      {item.label}: <span className="font-medium">{formatValue(item.values[index] ?? 0)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      {axisLabels ? (
        <div className="text-fg-subtle flex justify-between pl-13 text-xs">
          {axisLabels.map((label) => <span key={label}>{label}</span>)}
        </div>
      ) : null}
      {series.length > 1 ? (
        <div className="text-fg-muted flex flex-wrap gap-4 pl-13 text-xs">
          {series.map((item) => (
            <span key={item.label} className="flex items-center gap-1.5">
              <span className={cn("h-0.5 w-3 rounded-full", chartTones[item.tone ?? "accent"].bg)} />
              {item.label}
            </span>
          ))}
        </div>
      ) : null}
      <figcaption className="sr-only">
        {series.map((item) => `${item.label}: ${item.values.map((value, index) => `${labels[index]} ${formatValue(value)}`).join(", ")}`).join(". ")}
      </figcaption>
    </figure>
  );
}
