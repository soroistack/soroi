import type { JobView } from "~/features/pipelines/pipelines";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useRepoHeader } from "~/features/browse/use-repo-header";
import { JobCard } from "~/features/pipelines/components/JobCard";
import { PipelineActions } from "~/features/pipelines/components/PipelineActions";
import { PipelineSummary } from "~/features/pipelines/components/PipelineSummary";
import { pipelinesUrl } from "~/features/pipelines/urls";
import { useLiveRefresh } from "~/features/pipelines/use-live-refresh";
import { useTRPC } from "~/platform/trpc-client";
import { Link } from "~/ui/Link";

// Keeps the order of the pipeline file, because jobs come sorted by stage.
function stagesOf(jobs: JobView[]) {
  const stages: { name: string; jobs: JobView[] }[] = [];
  for (const j of jobs) {
    const last = stages.at(-1);
    if (last && last.name === j.stage) last.jobs.push(j);
    else stages.push({ name: j.stage, jobs: [j] });
  }
  return stages;
}

export function PipelinePage({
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
  const options = trpc.pipelines.get.queryOptions({ ns, name, id });
  const { data } = useSuspenseQuery(options);
  const { pipeline: p, canRun } = data;
  useLiveRefresh(
    options.queryKey,
    p.state === "pending" || p.state === "running",
  );
  return (
    <div>
      <Link
        href={pipelinesUrl(repo)}
        className="text-fg-muted hover:text-fg text-sm"
      >
        Pipelines
      </Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
        <PipelineSummary repo={repo} pipeline={p} />
        {canRun && <PipelineActions repo={repo} pipeline={p} />}
      </div>
      {p.error && (
        <div className="rounded-panel border-danger/40 bg-danger/10 mt-6 border p-4 text-sm">
          <p className="text-danger font-medium">
            The pipeline file has an error, so no job ran.
          </p>
          <p className="text-fg mt-1 font-mono text-xs">{p.error}</p>
        </div>
      )}
      {p.jobs.length > 0 && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {stagesOf(p.jobs).map((s) => (
            <section key={s.name} className="min-w-0">
              <h3 className="text-caption text-fg-muted mb-2 font-medium">
                {s.name}
              </h3>
              <div className="flex flex-col gap-2">
                {s.jobs.map((j) => (
                  <JobCard key={j.id} repo={repo} job={j} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
