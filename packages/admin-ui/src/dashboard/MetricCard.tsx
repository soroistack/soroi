import type { ReactNode } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Sparkline } from "../charts/Sparkline";
import { cn } from "../theme/class-names";

interface MetricCardProps {
  label: ReactNode;
  value: ReactNode;
  change?: {
    // Shown as is, e.g. "12.4%".
    value: string;
    direction: "up" | "down";
    // Whether this direction is good. Down is good for costs and refunds.
    good?: boolean;
  };
  // After the change, e.g. "vs previous 30 days".
  comparison?: ReactNode;
  // Recent values, drawn as a small line under the number.
  trend?: readonly number[];
  className?: string;
}

export function MetricCard({
  label,
  value,
  change,
  comparison,
  trend,
  className,
}: MetricCardProps) {
  const good = change ? (change.good ?? change.direction === "up") : false;
  const Arrow = change?.direction === "down" ? ArrowDown : ArrowUp;

  return (
    <div
      className={cn(
        "border-line bg-surface rounded-card flex flex-col gap-2 border p-5",
        className,
      )}
    >
      <span className="text-fg-muted text-sm">{label}</span>
      <span className="text-3xl font-semibold tracking-tight tabular-nums">
        {value}
      </span>
      {change || comparison ? (
        <span className="text-fg-subtle flex flex-wrap items-center gap-1.5 text-xs">
          {change ? (
            <span
              className={cn(
                "flex items-center gap-0.5 font-medium tabular-nums",
                good ? "text-success" : "text-danger",
              )}
            >
              <Arrow className="size-3.5" />
              {change.value}
            </span>
          ) : null}
          {comparison}
        </span>
      ) : null}
      {trend ? (
        <Sparkline values={trend} tone={change && !good ? "danger" : "accent"} className="mt-1" />
      ) : null}
    </div>
  );
}
