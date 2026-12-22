import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Users } from "lucide-react";
import { pageTitle } from "~/features/pages/page-cache";
import { useTRPC } from "~/platform/trpc-client";

export function SharedSidebarList() {
  const trpc = useTRPC();
  const { data: pages } = useSuspenseQuery(trpc.access.withMe.queryOptions());
  if (pages.length === 0) return null;
  return (
    <>
      <div className="mt-2 flex items-baseline gap-2 pl-2.5 text-sm font-medium">
        Shared with you
        <span className="text-fg-subtle text-caption tabular-nums">
          {pages.length}
        </span>
      </div>
      <nav className="flex flex-col gap-px">
        {pages.map((row) => (
          <Link
            key={row.id}
            to="/p/$pageId"
            params={{ pageId: row.id }}
            title={`Shared by ${row.sharedBy}`}
            className="group rounded-control text-fg-muted hover:bg-raised/70 hover:text-fg data-[status=active]:bg-raised data-[status=active]:text-fg flex items-center gap-2 px-2.5 py-1.5 text-sm"
          >
            <Users className="text-fg-subtle group-data-[status=active]:text-accent size-3.5 shrink-0" />
            <span className="min-w-0 flex-1 truncate">
              {pageTitle(row.title)}
            </span>
          </Link>
        ))}
      </nav>
    </>
  );
}
