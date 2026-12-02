import type { BranchSummary } from "~/features/translations/translation-types";
import { Link } from "@tanstack/react-router";
import { GitBranch, GitMerge } from "lucide-react";
import { Badge } from "~/ui/Badge";
import { formatTime } from "~/ui/format-time";

function count(total: number, word: string) {
  return `${total} ${word}${total === 1 ? "" : "s"}`;
}

export function BranchListItem({
  slug,
  branch,
}: {
  slug: string;
  branch: BranchSummary;
}) {
  const merged = Boolean(branch.mergedAt);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
      {merged ? (
        <GitMerge className="text-fg-subtle size-4 shrink-0" />
      ) : (
        <GitBranch className="text-plasma size-4 shrink-0" />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Link
          to="/p/$project/branches/$branch"
          params={{ project: slug, branch: branch.name }}
          className="hover:text-accent truncate font-mono text-sm font-medium"
        >
          {branch.name}
        </Link>
        <p className="text-caption text-fg-subtle">
          from <span className="font-mono">{branch.parentName ?? "main"}</span>{" "}
          · {count(branch.texts, "text")} · {count(branch.newKeys, "new key")} ·{" "}
          {count(branch.changes, "change")}
          {branch.mergedAt
            ? ` · merged ${formatTime(branch.mergedAt)}`
            : ` · ${branch.createdBy ?? "Someone"} started it ${formatTime(branch.createdAt)}`}
        </p>
      </div>
      {branch.conflicts > 0 ? (
        <Badge tone="danger">{count(branch.conflicts, "conflict")}</Badge>
      ) : null}
      {merged && branch.mergeChangeNumber ? (
        <Link
          to="/p/$project/changes/$number"
          params={{ project: slug, number: String(branch.mergeChangeNumber) }}
          className="text-caption text-fg-muted hover:text-accent font-mono"
        >
          #{branch.mergeChangeNumber}
        </Link>
      ) : null}
      {merged ? null : (
        <Link
          to="/p/$project"
          params={{ project: slug }}
          search={{ branch: branch.name }}
          className="text-caption text-accent hover:underline"
        >
          Edit texts
        </Link>
      )}
    </li>
  );
}
