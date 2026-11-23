import type { Commit, RepoContext } from "../app/types";
import { Link } from "../ui/Link";
import { RelativeTime } from "../ui/RelativeTime";
import { commitUrl, commitsUrl, shortSha } from "./urls";

type Props = { repo: RepoContext; commit: Commit; path: string; commitCount?: number };

export function LastCommitBar({ repo, commit, path, commitCount }: Props) {
  return (
    <div className="flex items-center gap-3 border-b border-line bg-raised px-4 py-2.5 text-sm">
      <span className="shrink-0 font-medium">{commit.authorName}</span>
      <Link href={commitUrl(repo, commit.sha)} className="min-w-0 flex-1 truncate text-muted hover:text-fg hover:underline">
        {commit.subject}
      </Link>
      <Link href={commitUrl(repo, commit.sha)} className="hidden font-mono text-xs text-faint hover:text-fg sm:inline">
        {shortSha(commit.sha)}
      </Link>
      <span className="hidden shrink-0 text-xs text-faint sm:inline">
        <RelativeTime unix={commit.authorDate} />
      </span>
      <Link href={commitsUrl(repo, repo.ref, path)} className="shrink-0 text-xs text-muted hover:text-fg">
        {commitCount !== undefined ? `${commitCount} commits` : "History"}
      </Link>
    </div>
  );
}
