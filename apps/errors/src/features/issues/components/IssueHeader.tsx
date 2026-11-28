import type { IssueData } from "~/features/issues/issue-types";
import { Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { IssueActions } from "~/features/issues/components/IssueActions";
import { StatusBadge } from "~/features/issues/components/StatusBadge";
import { formatCount, formatRelative } from "~/ui/format-relative";

export function IssueHeader({
  project,
  issue,
  prompt,
  now,
}: {
  project: string;
  issue: IssueData;
  prompt: string;
  now: Date;
}) {
  return (
    <div className="border-line flex flex-col gap-4 border-b px-4 py-5 sm:px-8">
      <Link
        to="/p/$project"
        params={{ project }}
        className="text-caption text-fg-muted hover:text-fg inline-flex w-fit items-center gap-1"
      >
        <ChevronLeft className="size-3.5" />
        Inbox
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={issue.status} />
            <span className="text-caption text-fg-subtle font-mono">
              #{issue.id}
            </span>
          </div>
          <h2 className="font-display text-title font-medium tracking-tight break-words">
            {issue.title}
          </h2>
          {issue.subtitle ? (
            <p className="text-fg-muted max-w-3xl font-mono text-sm break-words">
              {issue.subtitle}
            </p>
          ) : null}
          <p className="text-caption text-fg-subtle">
            <span className="text-fg font-mono tabular-nums">
              {formatCount(issue.eventCount)}
            </span>{" "}
            events ·{" "}
            <span className="text-fg font-mono tabular-nums">
              {formatCount(issue.userCount)}
            </span>{" "}
            users · first seen {formatRelative(issue.firstSeen, now)} · last
            seen {formatRelative(issue.lastSeen, now)}
          </p>
        </div>
        <IssueActions
          project={project}
          issueId={issue.id}
          status={issue.status}
          prompt={prompt}
        />
      </div>
    </div>
  );
}
