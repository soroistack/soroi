import type { PageOf } from "../app/types";
import { ChecksList } from "../checks/ChecksList";
import { Link } from "../ui/Link";
import { RelativeTime } from "../ui/RelativeTime";
import { DiffFileView } from "./DiffFileView";
import { commitUrl, shortSha, treeUrl } from "./urls";

export function CommitPage({ page }: { page: PageOf<"commit"> }) {
  const { repo } = page;
  const { commit, diff, checks, checkState } = page.data;
  const additions = diff.files.reduce((n, f) => n + f.additions, 0);
  const deletions = diff.files.reduce((n, f) => n + f.deletions, 0);
  return (
    <div>
      <div className="rounded-lg border border-line bg-panel p-4">
        <h2 className="text-base font-semibold">{commit.subject}</h2>
        {commit.body && <pre className="mt-2 font-sans text-sm whitespace-pre-wrap text-muted">{commit.body}</pre>}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
          <span>
            <span className="font-medium text-fg">{commit.authorName}</span> committed <RelativeTime unix={commit.authorDate} />
          </span>
          <span className="font-mono">{commit.sha}</span>
          {commit.parents.map((p) => (
            <span key={p}>
              Parent{" "}
              <Link href={commitUrl(repo, p)} className="font-mono text-accent hover:underline">
                {shortSha(p)}
              </Link>
            </span>
          ))}
          <Link href={treeUrl(repo, commit.sha)} className="ml-auto text-accent hover:underline">
            Browse files
          </Link>
        </div>
      </div>
      {checks.length > 0 && (
        <div className="mt-4">
          <ChecksList checks={checks} combined={checkState} />
        </div>
      )}
      <p className="mt-5 mb-3 text-sm text-muted">
        {diff.files.length} {diff.files.length === 1 ? "file" : "files"} changed, <span className="text-add">+{additions}</span>{" "}
        <span className="text-del">-{deletions}</span>
      </p>
      <div className="space-y-4">
        {diff.files.map((f, i) => (
          <DiffFileView key={i} file={f} repo={repo} sha={commit.sha} />
        ))}
      </div>
      {diff.truncated && <p className="mt-4 text-center text-sm text-muted">This diff is too large to show in full.</p>}
    </div>
  );
}
