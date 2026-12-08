import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { BreadcrumbList } from "~/features/issues/components/BreadcrumbList";
import { Panel } from "~/features/issues/components/Panel";
import { ReportFacts } from "~/features/reports/components/ReportFacts";
import { useTRPC } from "~/platform/trpc-client";
import { formatTime } from "~/ui/format-time";

const route = getRouteApi("/_app/p/$project/reports/$reportId");

export function ReportPage() {
  const trpc = useTRPC();
  const { project, reportId } = route.useParams();
  const { data } = useSuspenseQuery(
    trpc.reports.get.queryOptions({ project, reportId: Number(reportId) }),
  );
  const { report } = data;

  return (
    <div className="flex flex-col">
      <div className="border-line flex flex-col gap-4 border-b px-4 py-5 sm:px-8">
        <Link
          to="/p/$project/reports"
          params={{ project }}
          className="text-caption text-fg-muted hover:text-fg inline-flex w-fit items-center gap-1"
        >
          <ChevronLeft className="size-3.5" />
          Reports
        </Link>
        <div className="flex flex-col gap-2">
          <span className="text-caption text-fg-subtle font-mono">
            Report #{report.id}
          </span>
          <h2 className="font-display text-title font-medium tracking-tight">
            Bug report from {report.email ?? "an anonymous person"}
          </h2>
          <p className="text-caption text-fg-subtle">
            {formatTime(report.createdAt)}
          </p>
        </div>
      </div>
      <div className="grid gap-8 px-4 py-6 sm:px-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <main className="flex min-w-0 flex-col gap-8">
          <Panel title="What they wrote">
            <p className="rounded-control bg-surface px-4 py-3 text-sm leading-6 break-words whitespace-pre-wrap">
              {report.message}
            </p>
          </Panel>
          {report.lastEventId ? (
            <Panel title="Last error before the report">
              {report.linkedIssue ? (
                <Link
                  to="/p/$project/issues/$issueId"
                  params={{
                    project,
                    issueId: String(report.linkedIssue.issueId),
                  }}
                  search={{ event: report.lastEventId }}
                  className="rounded-control bg-surface hover:bg-raised flex flex-col gap-0.5 px-4 py-3 transition-colors"
                >
                  <span className="font-medium">
                    {report.linkedIssue.title}
                  </span>
                  <span className="text-caption text-fg-subtle font-mono">
                    Issue #{report.linkedIssue.issueId} · event{" "}
                    {report.lastEventId.slice(0, 8)}
                  </span>
                </Link>
              ) : (
                <p className="text-fg-muted text-sm">
                  Event{" "}
                  <span className="font-mono">
                    {report.lastEventId.slice(0, 8)}
                  </span>{" "}
                  did not arrive. The app may have had error reports off.
                </p>
              )}
            </Panel>
          ) : null}
          {report.breadcrumbs.length > 0 ? (
            <BreadcrumbList breadcrumbs={report.breadcrumbs} />
          ) : null}
        </main>
        <aside className="flex flex-col gap-6">
          <ReportFacts report={report} />
        </aside>
      </div>
    </div>
  );
}
