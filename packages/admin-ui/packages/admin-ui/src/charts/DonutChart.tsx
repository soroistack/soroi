import type { ReactNode } from "react";
import type { ChartTone } from "./chart-tones";
import { cn } from "../theme/class-names";
import { chartTones } from "./chart-tones";

export interface DonutSegment {
  label: string;
  value: number;
  tone: ChartTone;
}

interface DonutChartProps {
  segments: readonly DonutSegment[];
  // Text in the middle, e.g. the total.
  centerValue?: ReactNode;
  centerLabel?: ReactNode;
  formatValue?: (value: number) => string;
  className?: string;
}

const radius = 15.9155; // Circumference of 100, so dash lengths are percentages.

export function DonutChart({
  segments,
  centerValue,
  centerLabel,
  formatValue = String,
  className,
}: DonutChartProps) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0) || 1;
  let offset = 0;

  return (
    <figure className={cn("@container", className)}>
      <div className="flex flex-col items-center gap-5 @md:flex-row">
      <div className="relative size-40 shrink-0">
        <svg viewBox="0 0 36 36" className="size-full -rotate-90">
          <circle cx={18} cy={18} r={radius} fill="none" className="stroke-muted" strokeWidth={4} />
          {segments.map((segment) => {
            const share = (segment.value / total) * 100;
            const circle = (
              <circle
                key={segment.label}
                cx={18}
                cy={18}
                r={radius}
                fill="none"
                className={chartTones[segment.tone].stroke}
                strokeWidth={4}
                strokeDasharray={`${Math.max(0, share - 0.8)} ${100 - share + 0.8}`}
                strokeDashoffset={-offset}
              >
                <title>{`${segment.label}: ${formatValue(segment.value)}`}</title>
              </circle>
            );
            offset += share;
            return circle;
          })}
        </svg>
        {centerValue !== undefined ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-semibold tabular-nums">{centerValue}</span>
            {centerLabel ? <span className="text-fg-subtle text-xs">{centerLabel}</span> : null}
          </div>
        ) : null}
      </div>
      <ul className="flex w-full min-w-0 flex-col gap-2 text-sm">
        {segments.map((segment) => (
          <li key={segment.label} className="flex items-center gap-2.5">
            <span className={cn("size-2.5 shrink-0 rounded-sm", chartTones[segment.tone].bg)} />
            <span className="text-fg-muted min-w-0 flex-1 truncate">{segment.label}</span>
            <span className="font-medium tabular-nums">{formatValue(segment.value)}</span>
            <span className="text-fg-subtle w-10 text-right text-xs tabular-nums">
              {Math.round((segment.value / total) * 100)}%
            </span>
          </li>
        ))}
      </ul>
      </div>
    </figure>
  );
}
