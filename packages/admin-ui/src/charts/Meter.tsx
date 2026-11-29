import type { ReactNode } from "react";
import type { ChartTone } from "./chart-tones";
import { cn } from "../theme/class-names";
import { chartTones } from "./chart-tones";

interface MeterProps {
  label: ReactNode;
  value: number;
  max: number;
  // Right-aligned text, e.g. "312 / 400 sets".
  detail?: ReactNode;
  tone?: ChartTone;
  className?: string;
}

// How full something is: storage space, a day's schedule, a monthly target.
export function Meter({ label, value, max, detail, tone = "accent", className }: MeterProps) {
  const percent = Math.min(100, Math.max(0, (value / (max || 1)) * 100));
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span>{label}</span>
        <span className="text-fg-muted text-xs tabular-nums">{detail ?? `${Math.round(percent)}%`}</span>
      </div>
      <div
        role="meter"
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={max}
        className="bg-muted h-2 overflow-hidden rounded-full"
      >
        <div className={cn("h-full rounded-full", chartTones[tone].bg)} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
