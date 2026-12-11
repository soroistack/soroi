import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { pageTitle } from "~/features/pages/page-cache";
import { useTRPC } from "~/platform/trpc-client";
import { formatRelative } from "~/ui/format-relative";

// Pages from other workspaces that people shared with you.
export function SharedPagesList({ now }: { now: Date }) {
  const trpc = useTRPC();
  const { data: pages } = useSuspenseQuery(trpc.access.withMe.queryOptions());
  if (pages.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-lg font-medium tracking-tight">
        Shared with you
      </h2>
      <ul className="rounded-panel bg-surface divide-line flex flex-col divide-y">
        {pages.map((row) => (
          <li key={row.id}>
            <Link
              to="/p/$pageId"
              params={{ pageId: row.id }}
              className="group hover:bg-raised/40 flex items-start gap-4 px-5 py-4 transition-colors"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="group-hover:text-accent truncate font-medium transition-colors">
                  {pageTitle(row.title)}
                </span>
                <span className="text-fg-subtle truncate text-sm">
                  Shared by {row.sharedBy}
                  {row.excerpt ? ` · ${row.excerpt.replace(/\s+/g, " ")}` : ""}
                </span>
              </span>
              <span className="text-fg-subtle text-caption shrink-0 pt-0.5 tabular-nums">
                {formatRelative(row.updatedAt, now)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
