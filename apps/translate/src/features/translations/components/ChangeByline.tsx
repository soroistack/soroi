import type { ChangeSourceName } from "~/features/translations/translations";
import { Link } from "@tanstack/react-router";
import { GitBranch, GitMerge } from "lucide-react";
import { SOURCE_LABELS } from "~/features/translations/translations";
import { Badge } from "~/ui/Badge";
import { formatTime } from "~/ui/format-time";

interface ChangeBylineProps {
  number: number;
  slug: string;
  authorName: string | null;
  source: ChangeSourceName;
  tokenName: string | null;
  // The branch the change was made on. Null for main.
  branch: string | null;
  // Set when the change merged this branch into main.
  mergedBranch: string | null;
  createdAt: Date;
}

// "#12 · Mari · MCP (token) · 23 Nov 2026, 14:02"
export function ChangeByline({
  number,
  slug,
  authorName,
  source,
  tokenName,
  branch,
  mergedBranch,
  createdAt,
}: ChangeBylineProps) {
  const tag = branch ?? mergedBranch;
  return (
    <p className="text-caption text-fg-subtle flex flex-wrap items-center gap-x-2 gap-y-1">
      <Link
        to="/p/$project/changes/$number"
        params={{ project: slug, number: String(number) }}
        className="text-fg-muted hover:text-accent font-mono"
      >
        #{number}
      </Link>
      <span>{authorName ?? "Deleted user"}</span>
      <Badge
        tone={source === "web" ? "neutral" : "accent"}
        title={tokenName ? `Token: ${tokenName}` : undefined}
      >
        {SOURCE_LABELS[source]}
      </Badge>
      {tag ? (
        <Link
          to="/p/$project/branches/$branch"
          params={{ project: slug, branch: tag }}
          title={
            branch ? `Made on branch ${tag}` : `Merged branch ${tag} into main`
          }
        >
          <Badge tone="branch" mono>
            {branch ? (
              <GitBranch className="size-3" />
            ) : (
              <GitMerge className="size-3" />
            )}
            {branch ? tag : `merged ${tag}`}
          </Badge>
        </Link>
      ) : null}
      <time dateTime={createdAt.toISOString()}>{formatTime(createdAt)}</time>
    </p>
  );
}
