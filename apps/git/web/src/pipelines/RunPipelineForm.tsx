import { api } from "../app/api";
import { navigate } from "../app/router";
import type { RepoContext } from "../app/types";
import { Button } from "../ui/Button";
import { FormError } from "../ui/FormError";
import { Select } from "../ui/Select";
import { useAction } from "../ui/useAction";
import { pipelineUrl } from "../browse/urls";

export function RunPipelineForm({ repo }: { repo: RepoContext }) {
  const run = useAction(async (ref: string) => {
    const p = await api<{ id: number }>("POST", `/api/repos/${repo.namespace}/${repo.name}/pipelines`, { ref });
    navigate(pipelineUrl(repo, p.id));
  });
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run.run(String(new FormData(e.currentTarget).get("ref")));
      }}
    >
      <Select name="ref" defaultValue={repo.defaultBranch} aria-label="Branch" className="h-8 font-mono text-xs">
        {repo.branches.map((b) => (
          <option key={b}>{b}</option>
        ))}
      </Select>
      <Button variant="primary" size="sm" disabled={run.busy}>
        Run pipeline
      </Button>
      {run.error && (
        <div className="w-full">
          <FormError message={run.error} />
        </div>
      )}
    </form>
  );
}
