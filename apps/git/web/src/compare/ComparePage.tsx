import type { PageOf } from "../app/types";
import { CommitRow } from "../browse/CommitRow";
import { DiffFileView } from "../browse/DiffFileView";
import { DiffStat } from "../browse/DiffStat";
import { mrUrl, newMrUrl } from "../browse/urls";
import { buttonClasses } from "../ui/buttonClasses";
import { EmptyState } from "../ui/EmptyState";
import { Link } from "../ui/Link";
import { panel } from "../ui/panel";
import { CompareForm } from "./CompareForm";

export function ComparePage({ page }: { page: PageOf<"compare"> }) {
  const { repo } = page;
  const { base, head, mode, error, commits, diff, canOpenMr, existingMr, headSha } = page.data;
  return (
    <div>
      <div className={`${panel} p-4 sm:p-5`}>
        <CompareForm repo={repo} base={base} head={head || repo.defaultBranch} mode={mode} />
      </div>
      {!head ? (
        <div className="mt-6">
          <EmptyState title="Compare two versions" icon="commit">
            Pick a base and what to compare it with: a branch, a tag or a commit SHA.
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
                files={diff?.files.length ?? 0}
                additions={diff?.files.reduce((n, f) => n + f.additions, 0) ?? 0}
                deletions={diff?.files.reduce((n, f) => n + f.deletions, 0) ?? 0}
              >
                <span>
                  <span className="font-medium text-fg">{commits.length}</span> {commits.length === 1 ? "commit" : "commits"}
                </span>
              </DiffStat>
            </div>
            {existingMr ? (
              <Link href={mrUrl(repo, existingMr)} className={buttonClasses("secondary", "sm")}>
                View merge request !{existingMr}
              </Link>
            ) : (
              canOpenMr && (
                <Link href={newMrUrl(repo, head, base)} className={buttonClasses("primary", "sm")}>
                  Open merge request
                </Link>
              )
            )}
          </div>
          {commits.length === 0 && (!diff || diff.files.length === 0) ? (
            <div className="mt-4">
              <EmptyState title="Nothing to compare" icon="check">
                {head} has no changes compared to {base}.
              </EmptyState>
            </div>
          ) : (
            <>
              {commits.length > 0 && (
                <ul className={`${panel} mt-4 divide-y divide-line overflow-hidden`}>
                  {commits.map((c) => (
                    <CommitRow key={c.sha} repo={repo} commit={c} />
                  ))}
                </ul>
              )}
              <div className="mt-6 space-y-4">
                {diff?.files.map((f, i) => (
                  <DiffFileView key={i} file={f} repo={repo} sha={headSha ?? head} />
                ))}
              </div>
              {diff?.truncated && <p className="mt-4 text-center text-sm text-fg-muted">This diff is too large to show in full.</p>}
            </>
          )}
        </>
      )}
    </div>
  );
}
