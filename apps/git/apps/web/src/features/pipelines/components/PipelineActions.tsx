import type { RepoHeader } from "~/features/browse/browse";
import type { PipelineView } from "~/features/pipelines/pipelines";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { pipelineUrl } from "~/features/pipelines/urls";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { FormError } from "~/ui/FormError";

export function PipelineActions({
  repo,
  pipeline: p,
}: {
  repo: RepoHeader;
  pipeline: PipelineView;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const target = { ns: repo.namespace, name: repo.name, id: p.id };
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: trpc.pipelines.pathKey() });
  const cancel = useMutation(
    trpc.pipelines.cancel.mutationOptions({ onSuccess: refresh }),
  );
  const retry = useMutation(
    trpc.pipelines.retry.mutationOptions({
      onSuccess: async (res) => {
        await refresh();
        await navigate({ href: pipelineUrl(repo, res.id) });
      },
    }),
  );
  const active = p.state === "pending" || p.state === "running";
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex gap-2">
        {active && (
          <Button
            size="sm"
            variant="danger"
            onClick={() => cancel.mutate(target)}
            disabled={cancel.isPending}
          >
            Cancel
          </Button>
        )}
        {!active && (
          <Button
            size="sm"
            onClick={() => retry.mutate(target)}
            disabled={retry.isPending}
          >
            Run again
          </Button>
        )}
      </div>
      <FormError
        message={cancel.error?.message ?? retry.error?.message ?? ""}
      />
    </div>
  );
}
