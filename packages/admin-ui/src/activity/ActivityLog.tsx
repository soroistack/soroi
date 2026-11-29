import type { ReactNode } from "react";
import { cn } from "../theme/class-names";

export interface ActivityItem {
  id: string;
  title: ReactNode;
  // e.g. "Today, 14:20" or "Nov 27, 13:06 · automatic".
  meta?: ReactNode;
  // A quoted note under the title.
  note?: ReactNode;
  // "accent" marks things people did; "neutral" marks system events.
  tone?: "accent" | "neutral";
}

export function ActivityLog({ items }: { items: readonly ActivityItem[] }) {
  return (
    <ol className="flex flex-col gap-5">
      {items.map((item) => (
        <li key={item.id} className="flex gap-3">
          <span
            className={cn(
              "mt-1.5 size-2 shrink-0 rounded-full",
              item.tone === "accent" ? "bg-accent" : "bg-line-strong",
            )}
          />
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-sm">{item.title}</span>
            {item.meta ? (
              <span className="text-fg-subtle text-xs">{item.meta}</span>
            ) : null}
            {item.note ? (
              <p className="bg-muted text-fg-muted rounded-control mt-1.5 px-3 py-2 text-sm">
                {item.note}
              </p>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
