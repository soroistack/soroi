import type { RepoHeader } from "~/features/browse/browse";
import type { MrSummary } from "~/features/merge-requests/merge-requests";
import { commitUrl, shortSha } from "~/features/browse/urls";
import { providerName } from "~/features/integrations/integrations";
import { externalLabel } from "~/features/linked/linked";
import { BranchLabel } from "~/features/merge-requests/components/BranchLabel";
import { MrStateBadge } from "~/features/merge-requests/components/MrStateBadge";
import { Link } from "~/ui/Link";
import { RelativeTime } from "~/ui/RelativeTime";

export function MrHeader({ repo, mr }: { repo: RepoHeader; mr: MrSummary }) {
  const branch = (b: string) => <BranchLabel repo={repo} branch={b} />;
  return (
    <div className="flex flex-col gap-3">
      <h2 className="font-display text-xl font-medium tracking-tight break-words sm:text-2xl">
        {mr.title}{" "}
        <span className="text-fg-subtle font-sans font-normal">
          {mr.external ? externalLabel(mr.external) : `!${mr.number}`}
        </span>
      </h2>
      <div className="text-fg-muted flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm">
        <MrStateBadge state={mr.state} />
        {mr.state === "merged" && mr.mergedBy ? (
          <>
            <span className="text-fg font-medium">{mr.mergedBy}</span> merged{" "}
            {branch(mr.sourceBranch)} into {branch(mr.targetBranch)}
          </>
        ) : mr.state === "merged" ? (
          <>
            {branch(mr.sourceBranch)} was merged into {branch(mr.targetBranch)}{" "}
            by a push
          </>
        ) : (
          <>
            <span className="text-fg font-medium">
              {mr.author || "A deleted user"}
            </span>{" "}
            wants to merge {branch(mr.sourceBranch)} into{" "}
            {branch(mr.targetBranch)}
          </>
        )}
        <span className="text-fg-subtle">
          · opened <RelativeTime unix={mr.createdAt} />
        </span>
        {mr.external && (
          <a
            href={mr.external.url}
            target="_blank"
            rel="noreferrer noopener"
            className="rounded-chip text-accent hover:underline"
          >
            Open on {providerName(mr.external.provider)}
          </a>
        )}
        {mr.state === "merged" && mr.mergeSha && (
          <span className="text-fg-subtle">
            · merge commit{" "}
            <Link
              href={commitUrl(repo, mr.mergeSha)}
              className="text-accent font-mono hover:underline"
            >
              {shortSha(mr.mergeSha)}
            </Link>
          </span>
        )}
      </div>
    </div>
  );
}
