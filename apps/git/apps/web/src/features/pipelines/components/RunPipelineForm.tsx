import type { RepoHeader } from "~/features/browse/browse";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { pipelineUrl } from "~/features/pipelines/urls";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { formText } from "~/ui/form-text";
import { FormError } from "~/ui/FormError";
import { Select } from "~/ui/Select";

export function RunPipelineForm({ repo }: { repo: RepoHeader }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const run = useMutation(
    trpc.pipelines.run.mutationOptions({
      onSuccess: async (res) => {
        await queryClient.invalidateQueries({
          queryKey: trpc.pipelines.pathKey(),
        });
        await navigate({ href: pipelineUrl(repo, res.id) });
      },
    }),
  );
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run.mutate({
          ns: repo.namespace,
          name: repo.name,
          ref: formText(new FormData(e.currentTarget), "ref"),
        });
      }}
    >
      <Select
        name="ref"
        defaultValue={repo.defaultBranch}
        aria-label="Branch"
        className="h-8 font-mono text-xs"
      >
        {repo.branches.map((b) => (
          <option key={b}>{b}</option>
        ))}
      </Select>
      <Button variant="primary" size="sm" disabled={run.isPending}>
        Run pipeline
      </Button>
      {run.error && (
        <div className="w-full">
          <FormError message={run.error.message} />
        </div>
      )}
    </form>
  );
}
