import type { ReportListItem } from "~/features/reports/report-types";
import { Link } from "@tanstack/react-router";
import { Badge } from "~/ui/Badge";
import { formatRelative } from "~/ui/format-relative";

export function ReportRow({
  report,
  now,
  showProject = false,
}: {
  report: ReportListItem;
  now: Date;
  showProject?: boolean;
}) {
  return (
    <Link
      to="/p/$project/reports/$reportId"
      params={{ project: report.projectId, reportId: String(report.id) }}
      className="hover:bg-raised/50 grid grid-cols-1 gap-3 px-5 py-3.5 transition-colors md:grid-cols-[minmax(0,1fr)_auto]"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <span className="truncate font-medium">{report.message}</span>
        <div className="text-caption text-fg-subtle flex flex-wrap items-center gap-x-3 gap-y-1">
          {showProject ? (
            <span className="text-fg-muted font-medium">
              {report.projectName}
            </span>
          ) : null}
          {report.linkedIssue ? (
            <Badge tone="danger">After an error</Badge>
          ) : null}
          <span>{report.email ?? "No email"}</span>
          {report.release ? (
            <span className="font-mono">{report.release}</span>
          ) : null}
          {report.os ? <span>{report.os}</span> : null}
        </div>
      </div>
      <span className="text-caption text-fg-subtle md:w-20 md:text-right">
        {formatRelative(report.createdAt, now)}
      </span>
    </Link>
  );
}
