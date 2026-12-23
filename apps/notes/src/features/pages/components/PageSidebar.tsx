import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useRouteContext } from "@tanstack/react-router";
import { Archive, CircleCheck, FileText, Globe } from "lucide-react";
import { SharedSidebarList } from "~/features/access/components/SharedSidebarList";
import { NewPageButton } from "~/features/pages/components/NewPageButton";
import { pageTitle } from "~/features/pages/page-cache";
import { useTaskLists } from "~/features/tasks/components/use-task-lists";
import { isTask } from "~/features/tasks/tasks";
import { useTRPC } from "~/platform/trpc-client";

export function PageSidebar() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.pages.list.queryOptions());
  const pages = data.pages.filter((row) => !isTask(row.plan));
  const { active, backlog } = useTaskLists();
  const { session } = useRouteContext({ from: "/_app" });
  return (
    <aside className="border-line bg-surface/50 hidden w-64 shrink-0 flex-col gap-2 overflow-y-auto border-r px-3 py-4 md:flex">
      {session.workspace ? (
        <>
          <Link
            to="/tasks"
            className="group rounded-control text-fg-muted hover:bg-raised/70 hover:text-fg data-[status=active]:bg-raised data-[status=active]:text-fg flex items-center gap-2 px-2.5 py-1.5 text-sm font-medium"
          >
            <CircleCheck className="text-fg-subtle group-data-[status=active]:text-accent size-3.5 shrink-0" />
            <span className="flex-1">Tasks</span>
            {active.length > 0 ? (
              <span className="text-fg-subtle text-caption tabular-nums">
                {active.length}
              </span>
            ) : null}
          </Link>
          {backlog.length > 0 ? (
            <Link
              to="/backlog"
              className="group rounded-control text-fg-subtle hover:bg-raised/70 hover:text-fg data-[status=active]:bg-raised data-[status=active]:text-fg flex items-center gap-2 px-2.5 py-1.5 text-sm"
            >
              <Archive className="group-data-[status=active]:text-accent size-3.5 shrink-0" />
              <span className="flex-1">Backlog</span>
              <span className="text-caption tabular-nums">
                {backlog.length}
              </span>
            </Link>
          ) : null}
          <div className="mt-2 flex items-center justify-between pl-2.5">
            <Link
              to="/"
              className="hover:text-accent flex items-baseline gap-2 text-sm font-medium"
            >
              Pages
              <span className="text-fg-subtle text-caption tabular-nums">
                {pages.length}
              </span>
            </Link>
            <NewPageButton compact />
          </div>
          <nav className="flex flex-col gap-px">
            {pages.map((row) => (
              <Link
                key={row.id}
                to="/p/$pageId"
                params={{ pageId: row.id }}
                className="group rounded-control text-fg-muted hover:bg-raised/70 hover:text-fg data-[status=active]:bg-raised data-[status=active]:text-fg flex items-center gap-2 px-2.5 py-1.5 text-sm"
              >
                <FileText className="text-fg-subtle group-data-[status=active]:text-accent size-3.5 shrink-0" />
                <span className="min-w-0 flex-1 truncate">
                  {pageTitle(row.title)}
                </span>
                {row.shared ? (
                  <Globe
                    aria-label="Shared"
                    className="text-accent/80 size-3 shrink-0"
                  />
                ) : null}
              </Link>
            ))}
          </nav>
        </>
      ) : null}
      <SharedSidebarList />
    </aside>
  );
}
