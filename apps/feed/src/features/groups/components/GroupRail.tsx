import type { GroupSummary } from "~/platform/router-types";
import { cn } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { Plus, Settings2 } from "lucide-react";

// The filter on wide screens. Narrow screens get GroupTabs above the feed.
export function GroupRail({
  groups,
  current,
}: {
  groups: GroupSummary[];
  current: string | null;
}) {
  const row =
    "rounded-control flex h-9 items-center gap-2 px-3 text-sm transition-colors";
  return (
    <nav
      aria-label="Groups"
      className="sticky top-10 hidden w-52 shrink-0 flex-col gap-1 self-start lg:flex"
    >
      <Link
        to="/"
        className={cn(
          row,
          current === null
            ? "bg-surface text-fg font-medium"
            : "text-fg-muted hover:bg-surface/60 hover:text-fg",
        )}
      >
        All groups
      </Link>
      {groups.map((group) => (
        <div key={group.id} className="group/row relative">
          <Link
            to="/"
            search={{ group: group.id }}
            className={cn(
              row,
              "pr-9",
              current === group.id
                ? "bg-surface text-fg font-medium"
                : "text-fg-muted hover:bg-surface/60 hover:text-fg",
            )}
          >
            <span className="truncate">{group.name}</span>
            <span className="text-fg-subtle text-caption ml-auto tabular-nums">
              {group.memberCount}
            </span>
          </Link>
          <Link
            to="/groups/$groupId"
            params={{ groupId: group.id }}
            aria-label={`${group.name} settings`}
            className="rounded-chip text-fg-subtle hover:text-fg absolute top-1/2 right-1.5 grid size-6 -translate-y-1/2 place-items-center opacity-0 transition-opacity group-hover/row:opacity-100 focus-visible:opacity-100"
          >
            <Settings2 className="size-3.5" />
          </Link>
        </div>
      ))}
      <Link
        to="/groups"
        search={{ new: true }}
        className={cn(row, "text-fg-subtle hover:text-fg mt-2")}
      >
        <Plus className="size-4" />
        New group
      </Link>
    </nav>
  );
}
