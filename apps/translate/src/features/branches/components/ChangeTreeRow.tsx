import type { TreeRow } from "~/features/branches/branch-tree";
import type {
  BranchSummary,
  ChangeSummary,
} from "~/features/translations/translation-types";
import { Link } from "@tanstack/react-router";
import { laneColor } from "~/features/branches/branch-tree";
import { ChangeByline } from "~/features/translations/components/ChangeByline";
import { formatTime } from "~/ui/format-time";

export function ChangeTreeRow({
  slug,
  row,
  indent,
  mergedLane,
}: {
  slug: string;
  row: TreeRow<ChangeSummary, BranchSummary>;
  // The graph's width. Row text starts after it.
  indent: number;
  // The lane of the branch this change merged in, if any.
  mergedLane?: number;
}) {
  if (row.kind === "fork") {
    const { branch } = row;
    return (
      <li
        className="text-caption text-fg-subtle flex h-14 items-center gap-1.5 pr-5"
        style={{ paddingLeft: indent }}
      >
        <Link
          to="/p/$project/branches/$branch"
          params={{ project: slug, branch: branch.name }}
          className="font-mono hover:underline"
          style={{ color: laneColor(row.lane) }}
        >
          {branch.name}
        </Link>
        <span>
          branched from{" "}
          <span className="text-fg-muted font-mono">
            {branch.parentName ?? "main"}
          </span>{" "}
          by {branch.createdBy ?? "someone"} · {formatTime(branch.createdAt)}
        </span>
      </li>
    );
  }
  const { change } = row;
  return (
    <li
      className="flex h-14 flex-col justify-center gap-0.5 overflow-hidden pr-5"
      style={{ paddingLeft: indent }}
    >
      <Link
        to="/p/$project/changes/$number"
        params={{ project: slug, number: String(change.number) }}
        className="text-fg hover:text-accent truncate text-sm font-medium"
      >
        {change.message}
      </Link>
      <div className="h-5 overflow-hidden">
        <ChangeByline
          number={change.number}
          slug={slug}
          authorName={change.authorName}
          source={change.source}
          tokenName={change.tokenName}
          branch={change.branch}
          mergedBranch={change.mergedBranch}
          createdAt={change.createdAt}
          branchColor={laneColor(row.lane)}
          hideSource
          mergedColor={
            mergedLane === undefined ? undefined : laneColor(mergedLane)
          }
        />
      </div>
    </li>
  );
}
