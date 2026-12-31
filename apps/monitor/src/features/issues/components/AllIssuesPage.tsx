import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { FolderPlus } from "lucide-react";
import { InboxEmpty } from "~/features/issues/components/InboxEmpty";
import { InboxToolbar } from "~/features/issues/components/InboxToolbar";
import { IssueRow } from "~/features/issues/components/IssueRow";
import { useTRPC } from "~/platform/trpc-client";
import { buttonVariants } from "~/ui/button-variants";
import { EmptyState } from "~/ui/EmptyState";

const route = getRouteApi("/_app/");

export function AllIssuesPage() {
  const trpc = useTRPC();
  const search = route.useSearch();
  const tab = search.tab ?? "inbox";
  const { data } = useSuspenseQuery(
    trpc.issues.listAll.queryOptions({
      tab,
      query: search.q,
      environment: search.env,
    }),
  );

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-8">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-title font-medium tracking-tight">
          Latest errors
        </h1>
        <p className="text-fg-muted">All projects, newest first.</p>
      </div>
      {data.projectCount === 0 ? (
        <EmptyState
          icon={FolderPlus}
          title="No projects yet"
          actions={
            <Link to="/new" className={buttonVariants({ variant: "primary" })}>
              New project
            </Link>
          }
        >
          Make a project for each app. Its errors show up here.
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-4">
          <InboxToolbar
            counts={data.counts}
            tab={tab}
            query={search.q}
            environments={data.environments}
            environment={search.env}
          />
          {data.issues.length === 0 ? (
            <InboxEmpty
              tab={tab}
              query={search.q}
              environment={search.env}
              resolved={data.counts.resolved}
            />
          ) : (
            <ul className="rounded-panel bg-surface divide-line flex flex-col divide-y overflow-hidden">
              {data.issues.map((issue) => (
                <li key={`${issue.projectId}-${issue.id}`}>
                  <IssueRow issue={issue} now={data.now} showProject />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </main>
  );
}
