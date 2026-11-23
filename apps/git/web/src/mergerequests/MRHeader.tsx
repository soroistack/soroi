import type { MergeRequest, RepoContext } from "../app/types";
import { Link } from "../ui/Link";
import { RelativeTime } from "../ui/RelativeTime";
import { commitUrl, shortSha, treeUrl } from "../browse/urls";
import { MRStateBadge } from "./MRStateBadge";

export function MRHeader({ repo, mr }: { repo: RepoContext; mr: MergeRequest }) {
  const branch = (b: string) => (
    <Link href={treeUrl(repo, b)} className="rounded bg-raised px-1.5 font-mono text-xs text-fg hover:underline">
      {b}
    </Link>
  );
  return (
    <div>
      <h2 className="text-xl font-semibold">
        {mr.title} <span className="font-normal text-faint">!{mr.number}</span>
      </h2>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
        <MRStateBadge state={mr.state} />
        {mr.state === "merged" && mr.mergedBy ? (
          <>
            <span className="font-medium text-fg">{mr.mergedBy}</span> merged {branch(mr.sourceBranch)} into {branch(mr.targetBranch)}
          </>
        ) : mr.state === "merged" ? (
          <>
            {branch(mr.sourceBranch)} was merged into {branch(mr.targetBranch)} by a push
          </>
        ) : (
          <>
            <span className="font-medium text-fg">{mr.author || "A deleted user"}</span> wants to merge {branch(mr.sourceBranch)} into{" "}
            {branch(mr.targetBranch)}
          </>
        )}
        <span className="text-faint">
          · opened <RelativeTime unix={mr.createdAt} />
        </span>
        {mr.state === "merged" && mr.mergeSha && (
          <span className="text-faint">
            · merge commit{" "}
            <Link href={commitUrl(repo, mr.mergeSha)} className="font-mono text-accent hover:underline">
              {shortSha(mr.mergeSha)}
            </Link>
          </span>
        )}
      </div>
    </div>
  );
}
