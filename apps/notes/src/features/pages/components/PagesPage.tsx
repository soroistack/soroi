import { buttonVariants, PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useRouteContext } from "@tanstack/react-router";
import { Globe } from "lucide-react";
import { NoWorkspace } from "~/features/access/components/NoWorkspace";
import { SharedPagesList } from "~/features/access/components/SharedPagesList";
import { NewPageButton } from "~/features/pages/components/NewPageButton";
import { pageTitle } from "~/features/pages/page-cache";
import { ViewSwitch } from "~/features/shell/components/ViewSwitch";
import { isTask } from "~/features/tasks/tasks";
import { useTRPC } from "~/platform/trpc-client";
import { formatRelative } from "~/ui/format-relative";

export function PagesPage() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.pages.list.queryOptions());
  // Tasks have their own list.
  const pages = data.pages.filter((row) => !isTask(row.plan));
  const count = pages.length;
  const { session } = useRouteContext({ from: "/_app" });
  if (!session.workspace)
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-10 sm:py-10">
        <NoWorkspace />
        <SharedPagesList now={data.now} />
      </div>
    );
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-10 sm:py-10">
      <ViewSwitch />
      <PageHeader
        title="Pages"
        description={
          count === 0
            ? null
            : `${count} ${count === 1 ? "page" : "pages"}, newest edit first.`
        }
        actions={
          <>
            <Link
              to="/import"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              Import
            </Link>
            <NewPageButton />
          </>
        }
      />
      {count === 0 ? (
        <div className="rounded-panel border-line-strong flex flex-col items-start gap-2 border border-dashed p-6">
          <p className="font-medium">Write your first page</p>
          <p className="text-fg-muted text-sm">
            Type [[ in a page to link another one. Paste images straight in.
            Every page saves as you type.
          </p>
        </div>
      ) : (
        <ul className="rounded-panel border-line bg-surface divide-line flex flex-col divide-y border">
          {pages.map((row) => (
            <li key={row.id}>
              <Link
                to="/p/$pageId"
                params={{ pageId: row.id }}
                className="group hover:bg-raised/40 flex items-start gap-4 px-5 py-4 transition-colors"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="group-hover:text-accent flex items-center gap-2 font-medium transition-colors">
                    <span className="truncate">{pageTitle(row.title)}</span>
                    {row.shared ? (
                      <Globe
                        aria-label="Shared"
                        className="text-accent/80 size-3.5 shrink-0"
                      />
                    ) : null}
                  </span>
                  <span className="text-fg-subtle truncate text-sm">
                    {row.excerpt.replace(/\s+/g, " ") || "Empty page"}
                  </span>
                </span>
                <span className="text-fg-subtle text-caption shrink-0 pt-0.5 tabular-nums">
                  {formatRelative(row.updatedAt, data.now)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <SharedPagesList now={data.now} />
    </div>
  );
}
