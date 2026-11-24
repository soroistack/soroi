import type { RepoHeader } from "~/features/browse/browse";
import type { JobState, PipelineView } from "~/features/pipelines/pipelines";
import { shortSha } from "~/features/browse/urls";
import { StateBadge } from "~/features/pipelines/components/StateBadge";
import { duration, shortRef } from "~/features/pipelines/pipelines";
import { pipelineUrl } from "~/features/pipelines/urls";
import { Link } from "~/ui/Link";
import { useNow } from "~/ui/now-context";
import { RelativeTime } from "~/ui/RelativeTime";

const dot: Record<JobState, string> = {
  success: "bg-ion",
  failed: "bg-danger",
  running: "bg-accent animate-breathe",
  pending: "bg-fg-subtle",
  created: "bg-line-strong",
  canceled: "bg-line-strong",
  skipped: "bg-line-strong",
};

export function PipelineRow({
  repo,
  pipeline: p,
}: {
  repo: RepoHeader;
  pipeline: PipelineView;
}) {
  const now = useNow();
  return (
    <li>
      <Link
        href={pipelineUrl(repo, p.id)}
        className="hover:bg-raised/50 focus:bg-raised/50 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 outline-none sm:px-5"
      >
        <span className="w-24 shrink-0">
          <StateBadge state={p.state} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm">
            <span className="font-medium">#{p.id}</span>
            <span className="text-fg-muted truncate font-mono text-xs">
              {shortRef(p.ref)}
            </span>
            <span className="text-fg-subtle font-mono text-xs">
              {shortSha(p.sha)}
            </span>
          </p>
          <p className="text-caption text-fg-subtle mt-1">
            {p.triggeredBy ? `${p.triggeredBy} pushed ` : "Started "}
            <RelativeTime unix={p.createdAt} />
          </p>
        </div>
        <span
          className="flex items-center gap-1"
          aria-label={`${p.jobs.length} jobs`}
        >
          {p.jobs.map((j) => (
            <span
              key={j.id}
              title={`${j.name}: ${j.state}`}
              className={`size-2 rounded-full ${dot[j.state]}`}
            />
          ))}
        </span>
        <span className="text-fg-subtle w-16 shrink-0 text-right font-mono text-xs">
          {duration(p.startedAt, p.finishedAt, now)}
        </span>
      </Link>
    </li>
  );
}
