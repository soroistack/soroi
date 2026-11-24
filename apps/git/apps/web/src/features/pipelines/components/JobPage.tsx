import { useSuspenseQuery } from "@tanstack/react-query";
import { useRepoHeader } from "~/features/browse/use-repo-header";
import { LiveLog } from "~/features/pipelines/components/LiveLog";
import { StateBadge } from "~/features/pipelines/components/StateBadge";
import { duration } from "~/features/pipelines/pipelines";
import { pipelineUrl } from "~/features/pipelines/urls";
import { useTRPC } from "~/platform/trpc-client";
import { Link } from "~/ui/Link";
import { useNow } from "~/ui/now-context";

export function JobPage({
  ns,
  name,
  id,
}: {
  ns: string;
  name: string;
  id: number;
}) {
  const repo = useRepoHeader(ns, name);
  const trpc = useTRPC();
  const now = useNow();
  const { data } = useSuspenseQuery(
    trpc.pipelines.job.queryOptions({ ns, name, id }),
  );
  const { job, pipeline, log } = data;
  return (
    <div>
      <Link
        href={pipelineUrl(repo, pipeline.id)}
        className="text-fg-muted hover:text-fg text-sm"
      >
        Pipeline #{pipeline.id}
      </Link>
      <div className="mt-2 mb-5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="font-display flex items-center gap-3 text-xl font-medium tracking-tight">
          {job.name} <StateBadge state={job.state} />
        </h2>
        <p className="text-fg-muted flex flex-wrap gap-x-3 text-sm">
          <span>Stage {job.stage}</span>
          {job.image && <span className="font-mono text-xs">{job.image}</span>}
          {job.runnerName && <span>on {job.runnerName}</span>}
          {job.startedAt && (
            <span className="font-mono text-xs">
              {duration(job.startedAt, job.finishedAt, now)}
            </span>
          )}
          {job.exitCode !== undefined && job.state === "failed" && (
            <span className="font-mono text-xs">exit {job.exitCode}</span>
          )}
        </p>
      </div>
      <LiveLog
        key={job.id}
        repo={repo}
        jobId={job.id}
        initial={log}
        state={job.state}
      />
    </div>
  );
}
