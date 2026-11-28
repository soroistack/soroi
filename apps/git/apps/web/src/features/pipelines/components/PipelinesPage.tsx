import { useSuspenseQuery } from "@tanstack/react-query";
import { useRepoHeader } from "~/features/browse/use-repo-header";
import { PipelineRow } from "~/features/pipelines/components/PipelineRow";
import { RunPipelineForm } from "~/features/pipelines/components/RunPipelineForm";
import { useLiveRefresh } from "~/features/pipelines/use-live-refresh";
import { useTRPC } from "~/platform/trpc-client";
import { EmptyState } from "~/ui/EmptyState";
import { panel } from "~/ui/panel";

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

export function PipelinesPage({ ns, name }: { ns: string; name: string }) {
  const repo = useRepoHeader(ns, name);
  const trpc = useTRPC();
  const options = trpc.pipelines.list.queryOptions({ ns, name });
  const { data } = useSuspenseQuery(options);
  const { pipelines, canRun, configFile } = data;
  useLiveRefresh(
    options.queryKey,
    pipelines.some((p) => p.state === "pending" || p.state === "running"),
  );
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-fg-muted text-sm">
          Runs from{" "}
          <span className="text-fg font-mono text-xs">{configFile}</span> on
          every push.
        </p>
        {canRun && pipelines.length > 0 && <RunPipelineForm repo={repo} />}
      </div>
      {pipelines.length === 0 ? (
        <EmptyState title="No pipelines yet" icon="pipeline">
          <p>
            Add <span className="font-mono text-xs">{configFile}</span> to the
            root of the repository and push. A runner picks up the jobs.
          </p>
          <pre className="rounded-control border-line bg-raised/50 text-fg mt-4 overflow-x-auto border p-3 text-left font-mono text-xs leading-5">
            {example}
          </pre>
        </EmptyState>
      ) : (
        <ul className={`${panel} divide-line divide-y overflow-hidden`}>
          {pipelines.map((p) => (
            <PipelineRow key={p.id} repo={repo} pipeline={p} />
          ))}
        </ul>
      )}
    </div>
  );
}
