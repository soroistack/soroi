import type { LucideIcon } from "lucide-react";
import { cn } from "../theme/class-names";

export interface Segment<TValue extends string> {
  value: TValue;
  label: string;
  icon?: LucideIcon;
}

interface SegmentedControlProps<TValue extends string> {
  segments: readonly Segment<TValue>[];
  value: TValue;
  onValueChange: (value: TValue) => void;
  // Accessible name, e.g. "View".
  label: string;
}

// Switches between views of the same data, e.g. Table and Board.
export function SegmentedControl<TValue extends string>({
  segments,
  value,
  onValueChange,
  label,
}: SegmentedControlProps<TValue>) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="bg-muted rounded-control flex h-9 items-center gap-0.5 p-0.5"
    >
      {segments.map((segment) => {
        const active = segment.value === value;
        const Icon = segment.icon;
        return (
          <button
            key={segment.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onValueChange(segment.value)}
            className={cn(
              "flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-3 text-sm transition-colors [&_svg]:size-4",
              active
                ? "bg-surface text-fg shadow-sm"
                : "text-fg-muted hover:text-fg",
            )}
          >
            {Icon ? <Icon /> : null}
            {segment.label}
          </button>
        );
      })}
    </div>
  );
}
