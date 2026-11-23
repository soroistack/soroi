import type { Commit, RepoContext } from "../app/types";
import { StatusIcon } from "../checks/StatusIcon";
import { Avatar } from "../ui/Avatar";
import { Link } from "../ui/Link";
import { RelativeTime } from "../ui/RelativeTime";
import { commitUrl, shortSha } from "./urls";

export function CommitRow({ repo, commit, status }: { repo: RepoContext; commit: Commit; status?: string }) {
  return (
    <li>
      <Link
        navRow
        href={commitUrl(repo, commit.sha)}
        className="flex items-center gap-3 px-4 py-3 outline-none transition-colors hover:bg-raised/50 focus:bg-raised/60 focus:shadow-row-focus sm:gap-4 sm:px-5"
      >
        <Avatar name={commit.authorName} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-fg">{commit.subject}</p>
          <p className="mt-0.5 truncate text-xs text-fg-muted">
            {commit.authorName} committed <RelativeTime unix={commit.authorDate} />
          </p>
        </div>
        <StatusIcon state={status} />
        <span className="shrink-0 rounded-chip border border-line bg-raised/60 px-1.5 font-mono text-xs leading-5 text-fg-muted">{shortSha(commit.sha)}</span>
      </Link>
    </li>
  );
}
