import type { Commit, Diff, RepoHeader } from "~/features/browse/browse";
import type { CheckStatus, CombinedState } from "~/features/checks/checks";
import { DiffFileView } from "~/features/browse/components/DiffFileView";
import { DiffStat } from "~/features/browse/components/DiffStat";
import { commitUrl, shortSha, treeUrl } from "~/features/browse/urls";
import { ChecksList } from "~/features/checks/components/ChecksList";
import { Avatar } from "~/ui/Avatar";
import { buttonClasses } from "~/ui/button-classes";
import { Link } from "~/ui/Link";
import { panel } from "~/ui/panel";
import { RelativeTime } from "~/ui/RelativeTime";

export function CommitView({
  repo,
  commit,
  diff,
  checks,
  checkState,
}: {
  repo: RepoHeader;
  commit: Commit;
  diff: Diff;
  checks: CheckStatus[];
  checkState: CombinedState;
}) {
  const additions = diff.files.reduce((n, f) => n + f.additions, 0);
  const deletions = diff.files.reduce((n, f) => n + f.deletions, 0);
  return (
    <div>
      <div className={`${panel} p-4 sm:p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 className="font-display min-w-0 text-xl font-medium tracking-tight break-words">
            {commit.subject}
          </h2>
          <Link
            href={treeUrl(repo, commit.sha)}
            className={buttonClasses("secondary", "sm")}
          >
            Browse files
          </Link>
        </div>
        {commit.body && (
          <pre className="text-fg-muted mt-3 font-sans text-sm whitespace-pre-wrap">
            {commit.body}
          </pre>
        )}
        <div className="border-line text-fg-muted mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-4 text-xs">
          <span className="flex items-center gap-2">
            <Avatar name={commit.authorName} size="sm" />
            <span>
              <span className="text-fg font-medium">{commit.authorName}</span>{" "}
              committed <RelativeTime unix={commit.authorDate} />
            </span>
          </span>
          <span className="text-fg-subtle font-mono break-all">
            {commit.sha}
          </span>
          {commit.parents.map((p) => (
            <span key={p}>
              Parent{" "}
              <Link
                href={commitUrl(repo, p)}
                className="text-accent font-mono hover:underline"
              >
                {shortSha(p)}
              </Link>
            </span>
          ))}
        </div>
      </div>
      {checks.length > 0 && (
        <div className="mt-4">
          <ChecksList checks={checks} combined={checkState} />
        </div>
      )}
      <div className="mt-6">
        <DiffStat
          files={diff.files.length}
          additions={additions}
          deletions={deletions}
        />
      </div>
      <div className="space-y-4">
        {diff.files.map((f) => (
          <DiffFileView
            key={`${f.oldPath}:${f.newPath}`}
            file={f}
            repo={repo}
            sha={commit.sha}
          />
        ))}
      </div>
      {diff.truncated && (
        <p className="text-fg-muted mt-4 text-center text-sm">
          This diff is too large to show in full.
        </p>
      )}
    </div>
  );
}
