import { useSuspenseQuery } from "@tanstack/react-query";
import { CommitRow } from "~/features/browse/components/CommitRow";
import { CompareForm } from "~/features/browse/components/CompareForm";
import { DiffFileView } from "~/features/browse/components/DiffFileView";
import { DiffStat } from "~/features/browse/components/DiffStat";
import { useRepoHeader } from "~/features/browse/use-repo-header";
import { mrUrl, newMrUrl } from "~/features/merge-requests/urls";
import { useTRPC } from "~/platform/trpc-client";
import { buttonClasses } from "~/ui/button-classes";
import { EmptyState } from "~/ui/EmptyState";
import { Link } from "~/ui/Link";
import { panel } from "~/ui/panel";

export function ComparePage({
  ns,
  name,
  spec,
}: {
  ns: string;
  name: string;
  spec: string;
}) {
  const repo = useRepoHeader(ns, name);
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.browse.compare.queryOptions({ ns, name, spec }),
  );
  const { base, head, mode, error, commits, diff, canOpenMr, existingMr } =
    data;
  const files = diff?.files ?? [];
  return (
    <div>
      <div className={`${panel} p-4 sm:p-5`}>
        <CompareForm
          repo={repo}
          base={base}
          head={head || repo.defaultBranch}
          mode={mode}
        />
      </div>
      {!head ? (
        <div className="mt-6">
          <EmptyState title="Compare two versions" icon="commit">
            Pick a base and what to compare it with: a branch, a tag or a commit
            SHA.
          </EmptyState>
        </div>
      ) : error ? (
        <div className="mt-6">
          <EmptyState title={error} icon="cross" />
        </div>
      ) : (
        <>
          <div className="mt-6 flex flex-wrap items-start gap-3">
            <div className="flex-1">
              <DiffStat
                files={files.length}
                additions={files.reduce((n, f) => n + f.additions, 0)}
                deletions={files.reduce((n, f) => n + f.deletions, 0)}
              >
                <span>
                  <span className="text-fg font-medium">{commits.length}</span>{" "}
                  {commits.length === 1 ? "commit" : "commits"}
                </span>
              </DiffStat>
            </div>
            {existingMr ? (
              <Link
                href={mrUrl(repo, existingMr)}
                className={buttonClasses("secondary", "sm")}
              >
                View merge request !{existingMr}
              </Link>
            ) : (
              canOpenMr && (
                <Link
                  href={newMrUrl(repo, head, base)}
                  className={buttonClasses("primary", "sm")}
                >
                  Open merge request
                </Link>
              )
            )}
          </div>
          {commits.length === 0 && files.length === 0 ? (
            <div className="mt-4">
              <EmptyState title="Nothing to compare" icon="check">
                {head} has no changes compared to {base}.
              </EmptyState>
            </div>
          ) : (
            <>
              {commits.length > 0 && (
                <ul
                  className={`${panel} divide-line mt-4 divide-y overflow-hidden`}
                >
                  {commits.map((c) => (
                    <CommitRow key={c.sha} repo={repo} commit={c} />
                  ))}
                </ul>
              )}
              <div className="mt-6 space-y-4">
                {files.map((f) => (
                  <DiffFileView
                    key={`${f.oldPath}:${f.newPath}`}
                    file={f}
                    repo={repo}
                    sha={data.headSha || head}
                  />
                ))}
              </div>
              {diff?.truncated && (
                <p className="text-fg-muted mt-4 text-center text-sm">
                  This diff is too large to show in full.
                </p>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
