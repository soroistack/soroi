import type { CSSProperties } from "react";
import type { PageOf } from "../app/types";
import { commitsUrl } from "../browse/urls";
import { buttonClasses } from "../ui/buttonClasses";
import { EmptyState } from "../ui/EmptyState";
import { Link } from "../ui/Link";
import { panel } from "../ui/panel";
import { BranchFilter } from "./BranchFilter";
import { CommitGraph } from "./CommitGraph";
import { GraphCommitRow } from "./GraphCommitRow";
import { graphWidth } from "./lanes";
import { graphUrl } from "./urls";
import { ViewToggle } from "./ViewToggle";

export function GraphPage({ page }: { page: PageOf<"graph"> }) {
  const { repo } = page;
  const { rows, refs, lanes, page: n, hasMore, branch } = page.data;
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <BranchFilter repo={repo} branch={branch} />
        <div className="ml-auto flex items-center gap-0.5 rounded-control border border-line bg-raised/40 p-0.5">
          <ViewToggle view="graph" listHref={commitsUrl(repo, branch || repo.defaultBranch)} graphHref={graphUrl(repo, branch)} />
        </div>
      </div>
      {rows.length === 0 ? (
        <EmptyState title="No commits here" icon="commit" />
      ) : (
        <div className={`${panel} overflow-x-auto py-1.5`}>
          <div className="relative min-w-2xl" style={{ "--graph-w": `${graphWidth(lanes)}px` } as CSSProperties}>
            <CommitGraph rows={rows} lanes={lanes} />
            <ul>
              {rows.map((r) => (
                <GraphCommitRow key={r.sha} repo={repo} row={r} refs={refs[r.sha]} />
              ))}
            </ul>
          </div>
        </div>
      )}
      {(n > 1 || hasMore) && (
        <div className="mt-5 flex justify-center gap-2">
          {n > 1 && (
            <Link href={graphUrl(repo, branch, n - 1)} className={buttonClasses("secondary", "sm")}>
              Newer
            </Link>
          )}
          {hasMore && (
            <Link href={graphUrl(repo, branch, n + 1)} className={buttonClasses("secondary", "sm")}>
              Older
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
