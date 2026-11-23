import type { Commit, RepoContext } from "../app/types";
import { StatusIcon } from "../checks/StatusIcon";
import { Link } from "../ui/Link";
import { RelativeTime } from "../ui/RelativeTime";
import { commitUrl, shortSha } from "./urls";

export function CommitRow({ repo, commit, status }: { repo: RepoContext; commit: Commit; status?: string }) {
  return (
    <li>
      <Link navRow href={commitUrl(repo, commit.sha)} className="flex items-center gap-4 px-4 py-2.5 outline-none hover:bg-hover focus:bg-hover">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{commit.subject}</p>
          <p className="mt-0.5 text-xs text-muted">
            {commit.authorName} committed <RelativeTime unix={commit.authorDate} />
          </p>
        </div>
        <StatusIcon state={status} />
        <span className="shrink-0 rounded border border-line px-1.5 font-mono text-xs leading-5 text-muted">{shortSha(commit.sha)}</span>
      </Link>
    </li>
  );
}
