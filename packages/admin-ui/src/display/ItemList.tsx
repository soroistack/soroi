import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { AdminLink } from "../provider/AdminLink";
import { cn } from "../theme/class-names";

export interface ListItem {
  id: string;
  title: ReactNode;
  detail?: ReactNode;
  // Big text at the left, e.g. a time "10:30" or a date.
  leading?: ReactNode;
  // Small content at the right, e.g. a <Badge> or a price.
  meta?: ReactNode;
  // Buttons for this row. They wrap under the text on small screens.
  actions?: ReactNode;
  href?: string;
  // "current" marks the row that is happening now; "done" and "muted" fade it.
  tone?: "current" | "done" | "muted";
}

interface ItemListProps {
  items: readonly ListItem[];
  empty?: ReactNode;
  className?: string;
}

// A list of records with optional actions: a day's jobs, a to-do list, recent messages.
export function ItemList({ items, empty, className }: ItemListProps) {
  if (items.length === 0 && empty) return <>{empty}</>;

  return (
    <ul className={cn("divide-line flex flex-col divide-y", className)}>
      {items.map((item) => {
        const body = (
          <>
            {item.leading !== undefined ? (
              <span
                className={cn(
                  "w-14 shrink-0 text-lg leading-tight font-semibold tabular-nums",
                  item.tone === "current" && "text-accent",
                )}
              >
                {item.leading}
              </span>
            ) : null}
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate font-medium">{item.title}</span>
              {item.detail ? (
                <span className="text-fg-muted truncate text-sm">{item.detail}</span>
              ) : null}
            </span>
            {item.meta ? <span className="shrink-0">{item.meta}</span> : null}
            {item.href ? <ChevronRight className="text-fg-subtle size-4 shrink-0" /> : null}
          </>
        );
        const rowClasses = "flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-control px-3 py-2.5";

        return (
          <li
            key={item.id}
            className={cn(
              "flex flex-col gap-2 py-1 sm:flex-row sm:items-center",
              item.tone === "current" && "bg-accent-soft/60 rounded-control",
              (item.tone === "done" || item.tone === "muted") && "opacity-60",
            )}
          >
            {item.href ? (
              <AdminLink href={item.href} className={cn(rowClasses, "hover:bg-hover transition-colors")}>
                {body}
              </AdminLink>
            ) : (
              <div className={rowClasses}>{body}</div>
            )}
            {item.actions ? (
              <div className="flex shrink-0 flex-wrap gap-2 px-3 pb-2 sm:p-0 sm:pr-3">
                {item.actions}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
