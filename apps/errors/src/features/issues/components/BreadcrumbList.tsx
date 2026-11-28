import type { Breadcrumb } from "~/features/events/event-types";
import { Panel } from "~/features/issues/components/Panel";
import { cn } from "~/ui/class-names";

export function BreadcrumbList({ breadcrumbs }: { breadcrumbs: Breadcrumb[] }) {
  return (
    <Panel
      title="What happened before"
      aside={`${breadcrumbs.length} breadcrumbs`}
    >
      <ol className="rounded-control border-line bg-surface divide-line divide-y border">
        {breadcrumbs.map((crumb, index) => (
          <li
            key={index}
            className="grid grid-cols-[6rem_6rem_minmax(0,1fr)] gap-3 px-4 py-2"
          >
            <span className="text-caption text-fg-subtle font-mono tabular-nums">
              {crumb.timestamp.slice(11, 19)}
            </span>
            <span className="text-caption text-fg-muted truncate">
              {crumb.category}
            </span>
            <span
              className={cn(
                "font-mono text-xs leading-5 break-words",
                crumb.level === "error" ? "text-danger" : "text-fg",
              )}
            >
              {crumb.message}
            </span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
