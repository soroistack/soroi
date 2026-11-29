import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { AdminLink } from "../provider/AdminLink";
import { cn } from "../theme/class-names";

export interface ActionListItem {
  id: string;
  title: ReactNode;
  detail?: ReactNode;
  tone?: "accent" | "warning" | "danger" | "info" | "neutral";
  href: string;
}

const dotClasses = {
  accent: "bg-accent",
  warning: "bg-warning",
  danger: "bg-danger",
  info: "bg-info",
  neutral: "bg-fg-subtle",
} as const;

// A list of things that need someone's attention, each linking to where it is solved.
export function ActionList({ items }: { items: readonly ActionListItem[] }) {
  return (
    <ul className="flex flex-col gap-1 p-2">
      {items.map((item) => (
        <li key={item.id}>
          <AdminLink
            href={item.href}
            className="hover:bg-hover rounded-control flex items-center gap-3 px-3 py-3 transition-colors"
          >
            <span
              className={cn(
                "size-2 shrink-0 rounded-full",
                dotClasses[item.tone ?? "neutral"],
              )}
            />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-sm font-medium">{item.title}</span>
              {item.detail ? (
                <span className="text-fg-subtle truncate text-xs">
                  {item.detail}
                </span>
              ) : null}
            </span>
            <ChevronRight className="text-fg-subtle size-4 shrink-0" />
          </AdminLink>
        </li>
      ))}
    </ul>
  );
}
