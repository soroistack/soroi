import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { MessageSquareWarning } from "lucide-react";
import { ReportRow } from "~/features/reports/components/ReportRow";
import { reportSnippet } from "~/features/reports/report-snippet";
import { useTRPC } from "~/platform/trpc-client";
import { buttonVariants } from "~/ui/button-variants";
import { CodeBlock } from "~/ui/CodeBlock";
import { EmptyState } from "~/ui/EmptyState";

const route = getRouteApi("/_app/p/$project/reports/");

export function ReportsPage() {
  const trpc = useTRPC();
  const { project } = route.useParams();
  const { data } = useSuspenseQuery(
    trpc.reports.list.queryOptions({ project }),
  );
  const { data: projectData } = useSuspenseQuery(
    trpc.projects.get.queryOptions({ project }),
  );

  if (data.reports.length === 0) {
    const snippet = reportSnippet(projectData);
    return (
      <div className="px-4 py-6 sm:px-8">
        <EmptyState
          icon={MessageSquareWarning}
          title="No bug reports yet"
          detail={<CodeBlock label="Send a bug report" code={snippet.code} />}
          actions={
            <Link
              to="/docs/$guide"
              params={{ guide: projectData.platform }}
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              Read the guide
            </Link>
          }
        >
          Add a “Report a bug” form to your app. Reports land here with the
          release, the steps before it and a link to the last error. They arrive
          even when automatic error reports are off.
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="px-4 py-6 sm:px-8">
      <ul className="rounded-panel bg-surface divide-line flex flex-col divide-y overflow-hidden">
        {data.reports.map((report) => (
          <li key={report.id}>
            <ReportRow project={project} report={report} now={data.now} />
          </li>
        ))}
      </ul>
    </div>
  );
}
