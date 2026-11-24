import type { RepoHeader } from "~/features/browse/browse";
import type { MrSummary } from "~/features/merge-requests/merge-requests";
import { StatusIcon } from "~/features/checks/components/StatusIcon";
import { externalLabel } from "~/features/linked/linked";
import { MrStateBadge } from "~/features/merge-requests/components/MrStateBadge";
import { mrUrl } from "~/features/merge-requests/urls";
import { Link } from "~/ui/Link";
import { RelativeTime } from "~/ui/RelativeTime";

export function MrRow({
  repo,
  mr,
  status,
}: {
  repo: RepoHeader;
  mr: MrSummary;
  status?: string;
}) {
  return (
    <li>
      <Link
        href={mrUrl(repo, mr.number)}
        className="hover:bg-raised/50 focus:bg-raised/60 focus:shadow-row-focus flex items-center gap-3 px-4 py-3 transition-colors outline-none sm:gap-4 sm:px-5"
      >
        <MrStateBadge state={mr.state} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm">
            <span className="text-fg truncate font-medium">{mr.title}</span>
            <StatusIcon state={status} className="size-3.5" />
          </p>
          <p className="text-fg-muted mt-0.5 truncate text-xs">
            <span className="font-mono">
              {mr.external ? externalLabel(mr.external) : `!${mr.number}`}
            </span>{" "}
            by {mr.author || "a deleted user"} ·{" "}
            <span className="font-mono">{mr.sourceBranch}</span> into{" "}
            <span className="font-mono">{mr.targetBranch}</span>
          </p>
        </div>
        <span className="text-fg-subtle hidden shrink-0 text-xs sm:inline">
          Updated <RelativeTime unix={mr.updatedAt} />
        </span>
      </Link>
    </li>
  );
}
