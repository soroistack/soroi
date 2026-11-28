import type { Commit, RepoView } from "~/features/browse/browse";
import { commitUrl, commitsUrl, shortSha } from "~/features/browse/urls";
import { Avatar } from "~/ui/Avatar";
import { Icon } from "~/ui/Icon";
import { Link } from "~/ui/Link";
import { RelativeTime } from "~/ui/RelativeTime";

interface Props {
  repo: RepoView;
  commit: Commit;
  path: string;
  commitCount?: number;
}

export function LastCommitBar({ repo, commit, path, commitCount }: Props) {
  return (
    <div className="border-line bg-raised/40 flex items-center gap-3 border-b px-4 py-2.5 text-sm sm:px-5">
      <Avatar name={commit.authorName} size="sm" />
      <span className="text-fg hidden shrink-0 font-medium sm:inline">
        {commit.authorName}
      </span>
      <Link
        href={commitUrl(repo, commit.sha)}
        className="rounded-chip text-fg-muted hover:text-fg min-w-0 flex-1 truncate hover:underline"
      >
        {commit.subject}
      </Link>
      <Link
        href={commitUrl(repo, commit.sha)}
        className="rounded-chip text-fg-subtle hover:text-fg hidden font-mono text-xs md:inline"
      >
        {shortSha(commit.sha)}
      </Link>
      <span className="text-fg-subtle hidden shrink-0 text-xs md:inline">
        <RelativeTime unix={commit.authorDate} />
      </span>
      <Link
        href={commitsUrl(repo, repo.ref, path)}
        className="rounded-chip text-fg-muted hover:bg-raised hover:text-fg flex shrink-0 items-center gap-1.5 px-1.5 py-0.5 text-xs transition-colors"
      >
        <Icon name="commit" className="size-3.5" />
        {commitCount !== undefined ? `${commitCount} commits` : "History"}
      </Link>
    </div>
  );
}
