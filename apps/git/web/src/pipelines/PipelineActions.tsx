import { api } from "../app/api";
import { navigate, refresh } from "../app/router";
import type { Pipeline, RepoContext } from "../app/types";
import { Button } from "../ui/Button";
import { FormError } from "../ui/FormError";
import { useAction } from "../ui/useAction";
import { pipelineUrl } from "../browse/urls";

export function PipelineActions({ repo, pipeline: p }: { repo: RepoContext; pipeline: Pipeline }) {
  const base = `/api/repos/${repo.namespace}/${repo.name}/pipelines/${p.id}`;
  const cancel = useAction(async () => {
    await api("POST", `${base}/cancel`, {});
    await refresh();
  });
  const retry = useAction(async () => {
    const next = await api<{ id: number }>("POST", `${base}/retry`, {});
    navigate(pipelineUrl(repo, next.id));
  });
  const active = p.state === "pending" || p.state === "running";
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex gap-2">
        {active && (
          <Button size="sm" variant="danger" onClick={() => cancel.run()} disabled={cancel.busy}>
            Cancel
          </Button>
        )}
        {!active && (
          <Button size="sm" onClick={() => retry.run()} disabled={retry.busy}>
            Run again
          </Button>
        )}
      </div>
      <FormError message={cancel.error || retry.error} />
    </div>
  );
}
