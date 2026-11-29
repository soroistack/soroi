import type { ChartTone } from "./chart-tones";
import { cn } from "../theme/class-names";
import { chartTones } from "./chart-tones";

interface SparklineProps {
  values: readonly number[];
  tone?: ChartTone;
  className?: string;
}

// A tiny trend line without axes, e.g. inside a MetricCard.
export function Sparkline({ values, tone = "accent", className }: SparklineProps) {
  const min = Math.min(...values);
  const max = Math.max(min + 1, ...values);
  const points = values
    .map((value, index) => `${(index / Math.max(1, values.length - 1)) * 100},${30 - ((value - min) / (max - min)) * 28 - 1}`)
    .join(" ");
  const toneClasses = chartTones[tone];

  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden className={cn("h-8 w-full", className)}>
      <polygon points={`0,30 ${points} 100,30`} className={toneClasses.fill} opacity={0.1} />
      <polyline points={points} fill="none" className={toneClasses.stroke} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
