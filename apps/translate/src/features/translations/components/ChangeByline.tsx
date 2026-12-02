import type { ChangeSourceName } from "~/features/translations/translations";
import { Link } from "@tanstack/react-router";
import { GitBranch, GitMerge } from "lucide-react";
import { MAIN_BRANCH } from "~/features/branches/branches";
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
  // Set when the change merged this branch (or main) into `branch`, or into main.
  mergedBranch: string | null;
  createdAt: Date;
  // The tree colors branch labels like their lanes. Elsewhere they keep the branch tone.
  branchColor?: string;
  mergedColor?: string;
  // Branch views leave out where the change came from (web, CLI, editor).
  hideSource?: boolean;
}

function tinted(color: string | undefined) {
  return color
    ? {
        color,
        borderColor: `color-mix(in oklab, ${color} 45%, transparent)`,
        backgroundColor: `color-mix(in oklab, ${color} 12%, transparent)`,
      }
    : undefined;
}

// "#12 · Mari · MCP · 23 Nov 2026, 14:02". The badge title names the token or the agent.
export function ChangeByline({
  number,
  slug,
  authorName,
  source,
  tokenName,
  branch,
  mergedBranch,
  createdAt,
  branchColor,
  mergedColor,
  hideSource,
}: ChangeBylineProps) {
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
      {hideSource ? null : (
        <Badge
          tone={source === "web" ? "neutral" : "accent"}
          title={
            tokenName
              ? `${source === "mcp" ? "Agent" : "Token"}: ${tokenName}`
              : undefined
          }
        >
          {SOURCE_LABELS[source]}
        </Badge>
      )}
      {branch ? (
        <Link
          to="/p/$project/branches/$branch"
          params={{ project: slug, branch }}
          title={`Made on branch ${branch}`}
        >
          <Badge tone="branch" mono style={tinted(branchColor)}>
            <GitBranch className="size-3" />
            {branch}
          </Badge>
        </Link>
      ) : null}
      {mergedBranch && mergedBranch !== MAIN_BRANCH ? (
        <Link
          to="/p/$project/branches/$branch"
          params={{ project: slug, branch: mergedBranch }}
          title={`Merged ${mergedBranch} into ${branch ?? MAIN_BRANCH}`}
        >
          <Badge tone="branch" mono style={tinted(mergedColor)}>
            <GitMerge className="size-3" />
            merged {mergedBranch}
          </Badge>
        </Link>
      ) : mergedBranch ? (
        <Badge
          tone="branch"
          mono
          title={`Merged main into ${branch}`}
          style={tinted(mergedColor)}
        >
          <GitMerge className="size-3" />
          merged main
        </Badge>
      ) : null}
      <time dateTime={createdAt.toISOString()}>{formatTime(createdAt)}</time>
    </p>
  );
}
