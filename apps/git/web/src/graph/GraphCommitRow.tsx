import type { RepoContext } from "../app/types";
import { commitUrl, shortSha } from "../browse/urls";
import { Avatar } from "../ui/Avatar";
import { Link } from "../ui/Link";
import { RelativeTime } from "../ui/RelativeTime";
import { RefBadges } from "./RefBadges";
import type { GraphRef, GraphRow } from "./types";

export function GraphCommitRow({ repo, row, refs }: { repo: RepoContext; row: GraphRow; refs?: GraphRef[] }) {
  const merge = row.parents.length > 1;
  return (
    <li>
      <Link
        navRow
        href={commitUrl(repo, row.sha)}
        className="flex h-9 items-center gap-3 pr-4 pl-(--graph-w) outline-none transition-colors hover:bg-raised/50 focus:bg-raised/60 focus:shadow-row-focus"
      >
        <RefBadges refs={refs} />
        <span className={`min-w-0 flex-1 truncate text-sm ${merge ? "text-fg-muted" : "font-medium text-fg"}`}>{row.subject}</span>
        <span className="flex shrink-0 items-center gap-2 text-xs text-fg-muted sm:w-36">
          <Avatar name={row.authorName} size="sm" />
          <span className="hidden truncate sm:inline">{row.authorName}</span>
        </span>
        <span className="w-24 shrink-0 text-right text-xs text-fg-subtle">
          <RelativeTime unix={row.authorDate} />
        </span>
        <span className="shrink-0 rounded-chip border border-line bg-raised/60 px-1.5 font-mono text-xs leading-5 text-fg-muted">{shortSha(row.sha)}</span>
      </Link>
    </li>
  );
}
