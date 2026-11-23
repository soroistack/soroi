import type { Commit, RepoContext } from "../app/types";
import { Avatar } from "../ui/Avatar";
import { Icon } from "../ui/Icon";
import { Link } from "../ui/Link";
import { RelativeTime } from "../ui/RelativeTime";
import { commitUrl, commitsUrl, shortSha } from "./urls";

type Props = { repo: RepoContext; commit: Commit; path: string; commitCount?: number };

export function LastCommitBar({ repo, commit, path, commitCount }: Props) {
  return (
    <div className="flex items-center gap-3 border-b border-line bg-raised/40 px-4 py-2.5 text-sm sm:px-5">
      <Avatar name={commit.authorName} size="sm" />
      <span className="hidden shrink-0 font-medium text-fg sm:inline">{commit.authorName}</span>
      <Link href={commitUrl(repo, commit.sha)} className="min-w-0 flex-1 truncate rounded-chip text-fg-muted hover:text-fg hover:underline">
        {commit.subject}
      </Link>
      <Link href={commitUrl(repo, commit.sha)} className="hidden rounded-chip font-mono text-xs text-fg-subtle hover:text-fg md:inline">
        {shortSha(commit.sha)}
      </Link>
      <span className="hidden shrink-0 text-xs text-fg-subtle md:inline">
        <RelativeTime unix={commit.authorDate} />
      </span>
      <Link
        href={commitsUrl(repo, repo.ref, path)}
        className="flex shrink-0 items-center gap-1.5 rounded-chip px-1.5 py-0.5 text-xs text-fg-muted transition-colors hover:bg-raised hover:text-fg"
      >
        <Icon name="commit" className="size-3.5" />
        {commitCount !== undefined ? `${commitCount} commits` : "History"}
      </Link>
    </div>
  );
}
