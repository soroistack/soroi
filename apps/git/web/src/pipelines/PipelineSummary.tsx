import type { Pipeline, RepoContext } from "../app/types";
import { Link } from "../ui/Link";
import { RelativeTime } from "../ui/RelativeTime";
import { commitUrl, shortSha, treeUrl } from "../browse/urls";
import { duration, shortRef } from "./duration";
import { StateBadge } from "./StateBadge";

export function PipelineSummary({ repo, pipeline: p }: { repo: RepoContext; pipeline: Pipeline }) {
  return (
    <div className="min-w-0">
      <h2 className="flex items-center gap-3 font-display text-xl font-medium tracking-tight">
        Pipeline #{p.id} <StateBadge state={p.state} />
      </h2>
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-muted">
        <Link href={treeUrl(repo, shortRef(p.ref))} className="font-mono text-xs text-fg hover:text-accent">
          {shortRef(p.ref)}
        </Link>
        <Link href={commitUrl(repo, p.sha)} className="font-mono text-xs hover:text-accent">
          {shortSha(p.sha)}
        </Link>
        <span>
          {p.triggeredBy ? `${p.triggeredBy} pushed ` : "Started "}
          <RelativeTime unix={p.createdAt} />
        </span>
        {p.startedAt && <span className="font-mono text-xs">{duration(p.startedAt, p.finishedAt)}</span>}
      </p>
    </div>
  );
}
