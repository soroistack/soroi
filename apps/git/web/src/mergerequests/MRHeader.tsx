import type { MergeRequest, RepoContext } from "../app/types";
import { Link } from "../ui/Link";
import { RelativeTime } from "../ui/RelativeTime";
import { commitUrl, shortSha } from "../browse/urls";
import { BranchLabel } from "./BranchLabel";
import { MRStateBadge } from "./MRStateBadge";

export function MRHeader({ repo, mr }: { repo: RepoContext; mr: MergeRequest }) {
  const branch = (b: string) => <BranchLabel repo={repo} branch={b} />;
  return (
    <div className="flex flex-col gap-3">
      <h2 className="font-display text-xl font-medium tracking-tight break-words sm:text-2xl">
        {mr.title} <span className="font-sans font-normal text-fg-subtle">!{mr.number}</span>
      </h2>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm text-fg-muted">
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
        <span className="text-fg-subtle">
          · opened <RelativeTime unix={mr.createdAt} />
        </span>
        {mr.state === "merged" && mr.mergeSha && (
          <span className="text-fg-subtle">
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
