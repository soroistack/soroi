import type { Pipeline, RepoContext } from "../app/types";
import { Link } from "../ui/Link";
import { RelativeTime } from "../ui/RelativeTime";
import { pipelineUrl, shortSha } from "../browse/urls";
import { duration, shortRef } from "./duration";
import { StateBadge } from "./StateBadge";

const dot: Record<string, string> = {
  success: "bg-ion",
  failed: "bg-danger",
  running: "bg-accent animate-breathe",
  pending: "bg-fg-subtle",
  created: "bg-line-strong",
  canceled: "bg-line-strong",
  skipped: "bg-line-strong",
};

export function PipelineRow({ repo, pipeline: p }: { repo: RepoContext; pipeline: Pipeline }) {
  return (
    <li>
      <Link navRow href={pipelineUrl(repo, p.id)} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 outline-none hover:bg-raised/50 focus:bg-raised/50 sm:px-5">
        <span className="w-24 shrink-0">
          <StateBadge state={p.state} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm">
            <span className="font-medium">#{p.id}</span>
            <span className="truncate font-mono text-xs text-fg-muted">{shortRef(p.ref)}</span>
            <span className="font-mono text-xs text-fg-subtle">{shortSha(p.sha)}</span>
          </p>
          <p className="mt-1 text-caption text-fg-subtle">
            {p.triggeredBy ? `${p.triggeredBy} pushed ` : "Started "}
            <RelativeTime unix={p.createdAt} />
          </p>
        </div>
        <span className="flex items-center gap-1" aria-label={`${p.jobs.length} jobs`}>
          {p.jobs.map((j) => (
            <span key={j.id} title={`${j.name}: ${j.state}`} className={`size-2 rounded-full ${dot[j.state]}`} />
          ))}
        </span>
        <span className="w-16 shrink-0 text-right font-mono text-xs text-fg-subtle">{duration(p.startedAt, p.finishedAt)}</span>
      </Link>
    </li>
  );
}
