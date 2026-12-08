import type { GroupSummary } from "~/platform/router-types";
import { cn } from "@soroi/ui";
import { Link } from "@tanstack/react-router";

// Text tabs that scroll sideways on narrow screens. The active one has a brighter fill.
export function GroupTabs({
  groups,
  current,
}: {
  groups: GroupSummary[];
  current: string | null;
}) {
  if (groups.length < 2) return null;
  const tab =
    "rounded-control flex h-8 shrink-0 items-center px-3 text-sm whitespace-nowrap transition-colors";
  const on = "bg-surface text-fg font-medium";
  const off = "text-fg-muted hover:text-fg";
  return (
    <nav
      aria-label="Groups"
      className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 lg:hidden"
    >
      <Link to="/" className={cn(tab, current === null ? on : off)}>
        All
      </Link>
      {groups.map((group) => (
        <Link
          key={group.id}
          to="/"
          search={{ group: group.id }}
          className={cn(tab, current === group.id ? on : off)}
        >
          {group.name}
        </Link>
      ))}
    </nav>
  );
}
