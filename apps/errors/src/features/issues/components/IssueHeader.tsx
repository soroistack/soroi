import type { RequestInfo } from "~/features/events/event-types";
import type { IssueData } from "~/features/issues/issue-types";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, ExternalLink } from "lucide-react";
import { IssueActions } from "~/features/issues/components/IssueActions";
import { StatusBadge } from "~/features/issues/components/StatusBadge";
import { newIssueUrl } from "~/features/issues/new-issue-url";
import { formatCount, formatRelative } from "~/ui/format-relative";

export function IssueHeader({
  project,
  issue,
  request,
  prompt,
  now,
}: {
  project: string;
  issue: IssueData;
  request: RequestInfo | null;
  prompt: string;
  now: Date;
}) {
  const protocol = request ? URL.parse(request.url)?.protocol : undefined;
  const openable =
    request?.method.toUpperCase() === "GET" &&
    (protocol === "http:" || protocol === "https:");
  return (
    <div className="flex flex-col gap-4 px-4 pt-6 sm:px-8">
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
          {request ? (
            <p className="flex max-w-3xl items-baseline gap-2 font-mono text-sm">
              <span className="text-fg-subtle shrink-0">
                {request.method.toUpperCase()}
              </span>
              {openable ? (
                <a
                  href={request.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-accent inline-flex min-w-0 items-baseline gap-1.5 break-all transition-colors hover:underline"
                >
                  {request.url}
                  <ExternalLink className="size-3.5 shrink-0 self-center" />
                </a>
              ) : (
                <span className="text-fg-muted min-w-0 break-all">
                  {request.url}
                </span>
              )}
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
          newIssueHref={newIssueUrl(project, issue)}
          status={issue.status}
          prompt={prompt}
        />
      </div>
    </div>
  );
}
