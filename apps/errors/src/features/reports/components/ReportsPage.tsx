import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { ReportRow } from "~/features/reports/components/ReportRow";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/p/$project/reports/");

export function ReportsPage() {
  const trpc = useTRPC();
  const { project } = route.useParams();
  const { data } = useSuspenseQuery(
    trpc.reports.list.queryOptions({ project }),
  );

  if (data.reports.length === 0) {
    return (
      <div className="flex flex-col items-start gap-1 px-4 py-16 sm:px-8">
        <p className="font-medium">No bug reports yet</p>
        <p className="text-fg-muted max-w-xl text-sm">
          People send them from the app with sendReport() in the JS SDK or
          send_report() in the Rust SDK. They arrive even when automatic error
          reports are off.
        </p>
      </div>
    );
  }

  return (
    <ul className="divide-line flex flex-col divide-y">
      {data.reports.map((report) => (
        <li key={report.id}>
          <ReportRow project={project} report={report} now={data.now} />
        </li>
      ))}
    </ul>
  );
}
