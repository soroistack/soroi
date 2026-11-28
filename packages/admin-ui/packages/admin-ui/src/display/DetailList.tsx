import type { ReactNode } from "react";
import { cn } from "../theme/class-names";

export interface DetailListItem {
  label: ReactNode;
  value: ReactNode;
  // rows: a bold total row with a line above it. grid: spans the whole row.
  emphasis?: boolean;
}

interface DetailListProps {
  items: readonly DetailListItem[];
  // "rows": label left, value right (summaries, totals).
  // "grid": label above value in columns (record details).
  layout?: "rows" | "grid";
  columns?: 1 | 2 | 3 | 4;
  className?: string;
}

const gridColumns = {
  1: "",
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-2 xl:grid-cols-3",
  4: "sm:grid-cols-2 xl:grid-cols-4",
} as const;

export function DetailList({
  items,
  layout = "rows",
  columns = 3,
  className,
}: DetailListProps) {
  if (layout === "grid") {
    return (
      <dl className={cn("grid gap-x-6 gap-y-4 text-sm", gridColumns[columns], className)}>
        {items.map((item, index) => (
          <div
            key={index}
            className={cn("flex min-w-0 flex-col gap-1", item.emphasis && "col-span-full")}
          >
            <dt className="text-fg-subtle text-xs">{item.label}</dt>
            <dd className="break-words">{item.value}</dd>
          </div>
        ))}
      </dl>
    );
  }

  return (
    <dl className={cn("flex flex-col gap-2.5 text-sm", className)}>
      {items.map((item, index) => (
        <div
          key={index}
          className={cn(
            "flex items-center justify-between gap-4",
            item.emphasis && "border-line mt-1 border-t pt-3.5",
          )}
        >
          <dt
            className={cn(
              item.emphasis ? "text-fg text-base font-semibold" : "text-fg-muted",
            )}
          >
            {item.label}
          </dt>
          <dd
            className={cn(
              "text-right tabular-nums",
              item.emphasis && "text-base font-semibold",
            )}
          >
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
