import type { ReactNode } from "react";
import { cn } from "../theme/class-names";

export interface BarListItem {
  label: ReactNode;
  value: number;
  // Small text after the label, e.g. "42 jobs".
  detail?: ReactNode;
}

interface BarListProps {
  items: readonly BarListItem[];
  formatValue?: (value: number) => string;
  className?: string;
}

// A ranking with bars behind the labels, e.g. revenue by service.
export function BarList({ items, formatValue = String, className }: BarListProps) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <ul className={cn("flex flex-col gap-1.5", className)}>
      {items.map((item, index) => (
        <li key={index} className="flex items-center gap-3 text-sm">
          <div className="relative h-8 min-w-0 flex-1">
            <div
              className="bg-accent-soft rounded-chip absolute inset-y-0 left-0"
              style={{ width: `${(item.value / max) * 100}%` }}
            />
            <div className="relative flex h-full items-center gap-2 px-2.5">
              <span className="truncate">{item.label}</span>
              {item.detail ? <span className="text-fg-subtle shrink-0 text-xs">{item.detail}</span> : null}
            </div>
          </div>
          <span className="w-20 shrink-0 text-right font-medium tabular-nums">{formatValue(item.value)}</span>
        </li>
      ))}
    </ul>
  );
}
