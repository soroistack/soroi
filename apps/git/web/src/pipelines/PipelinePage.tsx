import type { Job, PageOf } from "../app/types";
import { Link } from "../ui/Link";
import { pipelinesUrl } from "../browse/urls";
import { JobCard } from "./JobCard";
import { PipelineActions } from "./PipelineActions";
import { PipelineSummary } from "./PipelineSummary";
import { useLiveRefresh } from "./useLiveRefresh";

// stagesOf keeps the order of the pipeline file, because jobs come sorted by stage.
function stagesOf(jobs: Job[]) {
  const stages: { name: string; jobs: Job[] }[] = [];
  for (const j of jobs) {
    const last = stages[stages.length - 1];
    if (last && last.name === j.stage) last.jobs.push(j);
    else stages.push({ name: j.stage, jobs: [j] });
  }
  return stages;
}

export function PipelinePage({ page }: { page: PageOf<"pipeline"> }) {
  const { repo } = page;
  const { pipeline: p, canRun } = page.data;
  useLiveRefresh(p.state === "pending" || p.state === "running");
  return (
    <div>
      <Link href={pipelinesUrl(repo)} className="text-sm text-fg-muted hover:text-fg">
        Pipelines
      </Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
        <PipelineSummary repo={repo} pipeline={p} />
        {canRun && <PipelineActions repo={repo} pipeline={p} />}
      </div>
      {p.error && (
        <div className="mt-6 rounded-panel border border-danger/40 bg-danger/10 p-4 text-sm">
          <p className="font-medium text-danger">The pipeline file has an error, so no job ran.</p>
          <p className="mt-1 font-mono text-xs text-fg">{p.error}</p>
        </div>
      )}
      {p.jobs.length > 0 && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {stagesOf(p.jobs).map((s) => (
            <section key={s.name} className="min-w-0">
              <h3 className="mb-2 text-caption font-medium text-fg-muted">{s.name}</h3>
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
