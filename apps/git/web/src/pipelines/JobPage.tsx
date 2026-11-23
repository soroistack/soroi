import type { PageOf } from "../app/types";
import { Link } from "../ui/Link";
import { pipelineUrl } from "../browse/urls";
import { duration } from "./duration";
import { LiveLog } from "./LiveLog";
import { StateBadge } from "./StateBadge";

export function JobPage({ page }: { page: PageOf<"job"> }) {
  const { repo } = page;
  const { job, pipeline, log } = page.data;
  return (
    <div>
      <Link href={pipelineUrl(repo, pipeline.id)} className="text-sm text-fg-muted hover:text-fg">
        Pipeline #{pipeline.id}
      </Link>
      <div className="mt-2 mb-5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="flex items-center gap-3 font-display text-xl font-medium tracking-tight">
          {job.name} <StateBadge state={job.state} />
        </h2>
        <p className="flex flex-wrap gap-x-3 text-sm text-fg-muted">
          <span>Stage {job.stage}</span>
          {job.image && <span className="font-mono text-xs">{job.image}</span>}
          {job.runnerName && <span>on {job.runnerName}</span>}
          {job.startedAt && <span className="font-mono text-xs">{duration(job.startedAt, job.finishedAt)}</span>}
          {job.exitCode !== undefined && job.exitCode !== null && job.state === "failed" && <span className="font-mono text-xs">exit {job.exitCode}</span>}
        </p>
      </div>
      <LiveLog key={job.id} repo={repo} jobId={job.id} initial={log} state={job.state} />
    </div>
  );
}
