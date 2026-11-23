import type { PageOf } from "../app/types";
import { EmptyState } from "../ui/EmptyState";
import { panel } from "../ui/panel";
import { PipelineRow } from "./PipelineRow";
import { RunPipelineForm } from "./RunPipelineForm";
import { useLiveRefresh } from "./useLiveRefresh";

const example = `stages: [build, test]
default:
  image: node:22
build:
  stage: build
  script: npm ci
test:
  stage: test
  script:
    - npm test`;

export function PipelinesPage({ page }: { page: PageOf<"pipelines"> }) {
  const { repo } = page;
  const { pipelines, canRun, configFile } = page.data;
  useLiveRefresh(pipelines.some((p) => p.state === "pending" || p.state === "running"));
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-fg-muted">
          Runs from <span className="font-mono text-xs text-fg">{configFile}</span> on every push.
        </p>
        {canRun && pipelines.length > 0 && <RunPipelineForm repo={repo} />}
      </div>
      {pipelines.length === 0 ? (
        <EmptyState title="No pipelines yet" icon="pipeline">
          <p>
            Add <span className="font-mono text-xs">{configFile}</span> to the root of the repository and push. A runner picks up the jobs.
          </p>
          <pre className="mt-4 overflow-x-auto rounded-control border border-line bg-raised/50 p-3 text-left font-mono text-xs leading-5 text-fg">{example}</pre>
        </EmptyState>
      ) : (
        <ul className={`${panel} divide-y divide-line overflow-hidden`}>
          {pipelines.map((p) => (
            <PipelineRow key={p.id} repo={repo} pipeline={p} />
          ))}
        </ul>
      )}
    </div>
  );
}
