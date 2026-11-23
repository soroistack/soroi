import type { MergeRequest, RepoContext } from "../app/types";
import { StatusIcon } from "../checks/StatusIcon";
import { Link } from "../ui/Link";
import { RelativeTime } from "../ui/RelativeTime";
import { mrUrl } from "../browse/urls";
import { MRStateBadge } from "./MRStateBadge";

export function MRRow({ repo, mr, status }: { repo: RepoContext; mr: MergeRequest; status?: string }) {
  return (
    <li>
      <Link navRow href={mrUrl(repo, mr.number)} className="flex items-center gap-3 px-4 py-2.5 outline-none hover:bg-hover focus:bg-hover">
        <MRStateBadge state={mr.state} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm">
            <span className="truncate font-medium">{mr.title}</span>
            <StatusIcon state={status} className="size-3.5" />
          </p>
          <p className="mt-0.5 truncate text-xs text-muted">
            !{mr.number} by {mr.author || "a deleted user"} · <span className="font-mono">{mr.sourceBranch}</span> into{" "}
            <span className="font-mono">{mr.targetBranch}</span>
          </p>
        </div>
        <span className="shrink-0 text-xs text-faint">
          Updated <RelativeTime unix={mr.updatedAt} />
        </span>
      </Link>
    </li>
  );
}
