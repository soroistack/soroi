import type { ReactNode } from "react";
import { cn } from "../theme/class-names";

export interface Bar {
  label: string;
  value: number;
  // "soft" is for comparison bars, e.g. last week.
  tone?: "accent" | "soft";
}

interface BarChartProps {
  bars: readonly Bar[];
  // Labels spread under the chart, e.g. ["Nov 14", "Nov 21", "Today"].
  axisLabels?: readonly string[];
  legend?: readonly { label: string; tone: "accent" | "soft" }[];
  // Big number above the chart, e.g. the total.
  headline?: ReactNode;
  detail?: ReactNode;
  formatValue?: (value: number) => string;
  className?: string;
}

const toneClasses = {
  accent: "bg-accent",
  soft: "bg-accent-soft",
} as const;

// Bars use percentage heights, so the chart renders final on the server.
export function BarChart({
  bars,
  axisLabels,
  legend,
  headline,
  detail,
  formatValue = String,
  className,
}: BarChartProps) {
  const max = Math.max(1, ...bars.map((bar) => bar.value));

  return (
    <figure className={cn("flex flex-col gap-5", className)}>
      {headline || legend ? (
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div className="flex items-baseline gap-3">
            {headline ? (
              <span className="text-2xl font-semibold tabular-nums">
                {headline}
              </span>
            ) : null}
            {detail ? (
              <span className="text-fg-subtle text-sm">{detail}</span>
            ) : null}
          </div>
          {legend ? (
            <div className="text-fg-muted flex gap-4 text-xs">
              {legend.map((item) => (
                <span key={item.label} className="flex items-center gap-1.5">
                  <span
                    className={cn("size-2.5 rounded-sm", toneClasses[item.tone])}
                  />
                  {item.label}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
      <div className="border-line flex h-48 items-end gap-1.5 border-b sm:gap-2.5">
        {bars.map((bar, index) => (
          <div
            key={`${bar.label}-${index}`}
            title={`${bar.label}: ${formatValue(bar.value)}`}
            className={cn(
              "min-w-0 flex-1 rounded-t-sm transition-opacity hover:opacity-80",
              toneClasses[bar.tone ?? "accent"],
            )}
            style={{ height: `${(bar.value / max) * 100}%` }}
          />
        ))}
      </div>
      {axisLabels ? (
        <div className="text-fg-subtle -mt-2 flex justify-between text-xs">
          {axisLabels.map((label) => (
            <span key={label}>{label}</span>
          ))}
        </div>
      ) : null}
      <figcaption className="sr-only">
        {bars.map((bar) => `${bar.label}: ${formatValue(bar.value)}`).join(", ")}
      </figcaption>
    </figure>
  );
}
