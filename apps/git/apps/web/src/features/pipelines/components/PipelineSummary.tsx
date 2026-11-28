import type { RepoHeader } from "~/features/browse/browse";
import type { PipelineView } from "~/features/pipelines/pipelines";
import { commitUrl, shortSha, treeUrl } from "~/features/browse/urls";
import { StateBadge } from "~/features/pipelines/components/StateBadge";
import { duration, shortRef } from "~/features/pipelines/pipelines";
import { Link } from "~/ui/Link";
import { useNow } from "~/ui/now-context";
import { RelativeTime } from "~/ui/RelativeTime";

export function PipelineSummary({
  repo,
  pipeline: p,
}: {
  repo: RepoHeader;
  pipeline: PipelineView;
}) {
  const now = useNow();
  return (
    <div className="min-w-0">
      <h2 className="font-display flex items-center gap-3 text-xl font-medium tracking-tight">
        Pipeline #{p.id} <StateBadge state={p.state} />
      </h2>
      <p className="text-fg-muted mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <Link
          href={treeUrl(repo, shortRef(p.ref))}
          className="text-fg hover:text-accent font-mono text-xs"
        >
          {shortRef(p.ref)}
        </Link>
        <Link
          href={commitUrl(repo, p.sha)}
          className="hover:text-accent font-mono text-xs"
        >
          {shortSha(p.sha)}
        </Link>
        <span>
          {p.triggeredBy ? `${p.triggeredBy} pushed ` : "Started "}
          <RelativeTime unix={p.createdAt} />
        </span>
        {p.startedAt && (
          <span className="font-mono text-xs">
            {duration(p.startedAt, p.finishedAt, now)}
          </span>
        )}
      </p>
    </div>
  );
}
