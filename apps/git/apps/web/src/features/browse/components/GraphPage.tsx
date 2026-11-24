import type { CSSProperties } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { BranchFilter } from "~/features/browse/components/BranchFilter";
import { CommitGraph } from "~/features/browse/components/CommitGraph";
import { GraphCommitRow } from "~/features/browse/components/GraphCommitRow";
import { ViewToggle } from "~/features/browse/components/ViewToggle";
import { graphUrl } from "~/features/browse/graph";
import { graphWidth } from "~/features/browse/graph-lanes";
import { commitsUrl } from "~/features/browse/urls";
import { useRepoHeader } from "~/features/browse/use-repo-header";
import { useTRPC } from "~/platform/trpc-client";
import { buttonClasses } from "~/ui/button-classes";
import { EmptyState } from "~/ui/EmptyState";
import { Link } from "~/ui/Link";
import { panel } from "~/ui/panel";

export function GraphPage({
  ns,
  name,
  branch,
  page,
}: {
  ns: string;
  name: string;
  branch: string;
  page: number;
}) {
  const repo = useRepoHeader(ns, name);
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.browse.graph.queryOptions({ ns, name, branch, page }),
  );
  const { rows, refs, lanes, hasMore } = data;
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <BranchFilter repo={repo} branch={branch} />
        <div className="rounded-control border-line bg-raised/40 ml-auto flex items-center gap-0.5 border p-0.5">
          <ViewToggle
            view="graph"
            listHref={commitsUrl(repo, branch || repo.defaultBranch)}
            graphHref={graphUrl(repo, branch)}
          />
        </div>
      </div>
      {rows.length === 0 ? (
        <EmptyState title="No commits here" icon="commit" />
      ) : (
        <div className={`${panel} overflow-x-auto py-1.5`}>
          <div
            className="relative min-w-2xl"
            style={{ "--graph-w": `${graphWidth(lanes)}px` } as CSSProperties}
          >
            <CommitGraph rows={rows} lanes={lanes} />
            <ul>
              {rows.map((r) => (
                <GraphCommitRow
                  key={r.sha}
                  repo={repo}
                  row={r}
                  refs={refs[r.sha]}
                />
              ))}
            </ul>
          </div>
        </div>
      )}
      {(page > 1 || hasMore) && (
        <div className="mt-5 flex justify-center gap-2">
          {page > 1 && (
            <Link
              href={graphUrl(repo, branch, page - 1)}
              className={buttonClasses("secondary", "sm")}
            >
              Newer
            </Link>
          )}
          {hasMore && (
            <Link
              href={graphUrl(repo, branch, page + 1)}
              className={buttonClasses("secondary", "sm")}
            >
              Older
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
