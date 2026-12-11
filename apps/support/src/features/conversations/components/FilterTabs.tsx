import { cn } from "@soroi/ui";
import { Link, useSearch } from "@tanstack/react-router";

const STATUSES = [
  { value: "open", label: "Open" },
  { value: "closed", label: "Closed" },
] as const;

const ASSIGNEES = [
  { value: "all", label: "Everyone" },
  { value: "me", label: "Mine" },
  { value: "none", label: "Unassigned" },
] as const;

const tabClass =
  "rounded-chip text-caption px-2.5 py-1 font-medium transition-colors";

function tabState(active: boolean) {
  return cn(
    tabClass,
    active
      ? "bg-raised text-fg"
      : "text-fg-muted hover:bg-raised/60 hover:text-fg",
  );
}

export function FilterTabs() {
  const search = useSearch({ from: "/_app/inbox" });
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex gap-1" role="group" aria-label="Status">
        {STATUSES.map((item) => (
          <Link
            key={item.value}
            to="/inbox"
            search={(prev) => ({ ...prev, status: item.value })}
            className={tabState(search.status === item.value)}
          >
            {item.label}
          </Link>
        ))}
      </div>
      <div className="flex gap-1" role="group" aria-label="Assignee">
        {ASSIGNEES.map((item) => (
          <Link
            key={item.value}
            to="/inbox"
            search={(prev) => ({ ...prev, assignee: item.value })}
            className={tabState(search.assignee === item.value)}
          >
            {item.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
