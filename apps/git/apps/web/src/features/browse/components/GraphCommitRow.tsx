import type { GraphRef, GraphRow } from "~/features/browse/graph";
import { RefBadges } from "~/features/browse/components/RefBadges";
import { commitUrl, shortSha } from "~/features/browse/urls";
import { Avatar } from "~/ui/Avatar";
import { Link } from "~/ui/Link";
import { RelativeTime } from "~/ui/RelativeTime";

export function GraphCommitRow({
  repo,
  row,
  refs,
}: {
  repo: { namespace: string; name: string };
  row: GraphRow;
  refs?: GraphRef[];
}) {
  const merge = row.parents.length > 1;
  return (
    <li>
      <Link
        href={commitUrl(repo, row.sha)}
        className="hover:bg-raised/50 focus:bg-raised/60 focus:shadow-row-focus flex h-9 items-center gap-3 pr-4 pl-(--graph-w) transition-colors outline-none"
      >
        <RefBadges refs={refs} />
        <span
          className={`min-w-0 flex-1 truncate text-sm ${merge ? "text-fg-muted" : "text-fg font-medium"}`}
        >
          {row.subject}
        </span>
        <span className="text-fg-muted flex shrink-0 items-center gap-2 text-xs sm:w-36">
          <Avatar name={row.authorName} size="sm" />
          <span className="hidden truncate sm:inline">{row.authorName}</span>
        </span>
        <span className="text-fg-subtle w-24 shrink-0 text-right text-xs">
          <RelativeTime unix={row.authorDate} />
        </span>
        <span className="rounded-chip border-line bg-raised/60 text-fg-muted shrink-0 border px-1.5 font-mono text-xs leading-5">
          {shortSha(row.sha)}
        </span>
      </Link>
    </li>
  );
}
