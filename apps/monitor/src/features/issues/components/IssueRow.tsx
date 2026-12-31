import type { IssueListItem } from "~/features/issues/issue-types";
import { Link } from "@tanstack/react-router";
import { StatusBadge } from "~/features/issues/components/StatusBadge";
import { formatCount, formatRelative } from "~/ui/format-relative";
import { Sparkline } from "~/ui/Sparkline";

export function IssueRow({
  issue,
  now,
  showProject = false,
}: {
  issue: IssueListItem;
  now: Date;
  showProject?: boolean;
}) {
  return (
    <Link
      to="/p/$project/issues/$issueId"
      params={{ project: issue.projectId, issueId: String(issue.id) }}
      className="hover:bg-raised/50 grid grid-cols-1 gap-3 px-5 py-3.5 transition-colors md:grid-cols-[minmax(0,1fr)_auto]"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="shrink-0 font-medium">{issue.title}</span>
          <span className="text-fg-muted truncate text-sm">
            {issue.subtitle}
          </span>
        </div>
        <div className="text-caption text-fg-subtle flex flex-wrap items-center gap-x-3 gap-y-1">
          {showProject ? (
            <span className="text-fg-muted font-medium">
              {issue.projectName}
            </span>
          ) : null}
          {issue.status === "new" || issue.status === "regressed" ? (
            <StatusBadge status={issue.status} />
          ) : null}
          {issue.environments.length > 0 ? (
            <span className="text-fg-muted">
              {issue.environments.join(", ")}
            </span>
          ) : null}
          {issue.request ? (
            <span className="truncate font-mono">{issue.request}</span>
          ) : null}
          <span>first seen {formatRelative(issue.firstSeen, now)}</span>
          {issue.firstRelease ? (
            <span className="font-mono">{issue.firstRelease}</span>
          ) : null}
        </div>
      </div>
      <div className="text-caption flex items-center gap-5 md:justify-end">
        <Sparkline
          values={issue.hourly}
          label={`Events per hour, last 24 hours`}
        />
        <div className="flex w-16 flex-col items-end">
          <span className="font-mono tabular-nums">
            {formatCount(issue.eventCount)}
          </span>
          <span className="text-2xs text-fg-subtle">events</span>
        </div>
        <div className="flex w-12 flex-col items-end">
          <span className="font-mono tabular-nums">
            {formatCount(issue.userCount)}
          </span>
          <span className="text-2xs text-fg-subtle">users</span>
        </div>
        <span className="text-fg-subtle w-20 text-right">
          {formatRelative(issue.lastSeen, now)}
        </span>
      </div>
    </Link>
  );
}
