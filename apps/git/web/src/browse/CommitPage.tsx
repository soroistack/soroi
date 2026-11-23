import type { PageOf } from "../app/types";
import { ChecksList } from "../checks/ChecksList";
import { Avatar } from "../ui/Avatar";
import { buttonClasses } from "../ui/buttonClasses";
import { Link } from "../ui/Link";
import { panel } from "../ui/panel";
import { RelativeTime } from "../ui/RelativeTime";
import { DiffFileView } from "./DiffFileView";
import { DiffStat } from "./DiffStat";
import { commitUrl, shortSha, treeUrl } from "./urls";

export function CommitPage({ page }: { page: PageOf<"commit"> }) {
  const { repo } = page;
  const { commit, diff, checks, checkState } = page.data;
  const additions = diff.files.reduce((n, f) => n + f.additions, 0);
  const deletions = diff.files.reduce((n, f) => n + f.deletions, 0);
  return (
    <div>
      <div className={`${panel} p-4 sm:p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 className="min-w-0 font-display text-xl font-medium tracking-tight break-words">{commit.subject}</h2>
          <Link href={treeUrl(repo, commit.sha)} className={buttonClasses("secondary", "sm")}>
            Browse files
          </Link>
        </div>
        {commit.body && <pre className="mt-3 font-sans text-sm whitespace-pre-wrap text-fg-muted">{commit.body}</pre>}
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-4 text-xs text-fg-muted">
          <span className="flex items-center gap-2">
            <Avatar name={commit.authorName} size="sm" />
            <span>
              <span className="font-medium text-fg">{commit.authorName}</span> committed <RelativeTime unix={commit.authorDate} />
            </span>
          </span>
          <span className="font-mono break-all text-fg-subtle">{commit.sha}</span>
          {commit.parents.map((p) => (
            <span key={p}>
              Parent{" "}
              <Link href={commitUrl(repo, p)} className="font-mono text-accent hover:underline">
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
        <DiffStat files={diff.files.length} additions={additions} deletions={deletions} />
      </div>
      <div className="space-y-4">
        {diff.files.map((f, i) => (
          <DiffFileView key={i} file={f} repo={repo} sha={commit.sha} />
        ))}
      </div>
      {diff.truncated && <p className="mt-4 text-center text-sm text-fg-muted">This diff is too large to show in full.</p>}
    </div>
  );
}
