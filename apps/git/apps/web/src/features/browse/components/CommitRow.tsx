import type { Commit, RepoHeader } from "~/features/browse/browse";
import { commitUrl, shortSha } from "~/features/browse/urls";
import { StatusIcon } from "~/features/checks/components/StatusIcon";
import { Avatar } from "~/ui/Avatar";
import { Link } from "~/ui/Link";
import { RelativeTime } from "~/ui/RelativeTime";

export function CommitRow({
  repo,
  commit,
  status,
}: {
  repo: Pick<RepoHeader, "namespace" | "name">;
  commit: Commit;
  status?: string;
}) {
  return (
    <li>
      <Link
        href={commitUrl(repo, commit.sha)}
        className="hover:bg-raised/50 focus:bg-raised/60 focus:shadow-row-focus flex items-center gap-3 px-4 py-3 transition-colors outline-none sm:gap-4 sm:px-5"
      >
        <Avatar name={commit.authorName} />
        <div className="min-w-0 flex-1">
          <p className="text-fg truncate text-sm font-medium">
            {commit.subject}
          </p>
          <p className="text-fg-muted mt-0.5 truncate text-xs">
            {commit.authorName} committed{" "}
            <RelativeTime unix={commit.authorDate} />
          </p>
        </div>
        <StatusIcon state={status} />
        <span className="rounded-chip border-line bg-raised/60 text-fg-muted shrink-0 border px-1.5 font-mono text-xs leading-5">
          {shortSha(commit.sha)}
        </span>
      </Link>
    </li>
  );
}
