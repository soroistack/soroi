import type { Range } from "~/features/clock/range";
import { cn } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { RANGES, rangeLabel } from "~/features/clock/range";

export function RangePicker({ value }: { value: Range }) {
  return (
    <nav aria-label="Days" className="bg-raised/60 rounded-control flex p-0.5">
      {RANGES.map((range) => (
        <Link
          key={range}
          to="/"
          search={{ range }}
          replace
          resetScroll={false}
          className={cn(
            "rounded-chip text-caption px-2.5 py-1 font-medium transition-colors",
            range === value
              ? "bg-surface text-fg shadow-highlight"
              : "text-fg-muted hover:text-fg",
          )}
        >
          {rangeLabel[range]}
        </Link>
      ))}
    </nav>
  );
}
