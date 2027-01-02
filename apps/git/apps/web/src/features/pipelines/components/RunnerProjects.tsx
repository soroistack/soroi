import type { ProjectRef, RunnerView } from "~/features/pipelines/pipelines";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { FormError } from "~/ui/FormError";
import { noAutofill } from "~/ui/no-autofill";
import { TextInput } from "~/ui/TextInput";

interface Props {
  runner: RunnerView;
  projects: ProjectRef[];
  isAdmin: boolean;
}

function summary(r: RunnerView) {
  if (r.scope === "instance") return "Every project on this instance";
  if (r.scope === "all") return "All projects you own, new ones too";
  if (r.projects.length === 0) return "No projects yet";
  return r.projects.map((p) => p.fullName).join(", ");
}

// Which projects a runner builds. Its owner can change them.
export function RunnerProjects({ runner, projects, isAdmin }: Props) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [scope, setScope] = useState(runner.scope);
  const [picked, setPicked] = useState(
    () => new Set(runner.projects.map((p) => p.id)),
  );
  const [filter, setFilter] = useState("");
  const save = useMutation(
    trpc.runners.setProjects.mutationOptions({
      onSuccess: async () => {
        setEditing(false);
        await queryClient.invalidateQueries({
          queryKey: trpc.runners.view.queryKey(),
        });
      },
    }),
  );
  const shown = projects.filter((p) =>
    p.fullName.toLowerCase().includes(filter.toLowerCase()),
  );
  const option = (value: RunnerView["scope"], label: string) => (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input
        type="radio"
        name={`scope-${runner.id}`}
        checked={scope === value}
        onChange={() => setScope(value)}
        className="accent-accent"
      />
      {label}
    </label>
  );

  if (!editing) {
    return (
      <div className="text-caption mt-2 ml-5 flex flex-wrap items-center gap-2">
        <span className="text-fg-muted">Projects:</span>
        <span className="text-fg min-w-0 truncate">{summary(runner)}</span>
        <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
          Change
        </Button>
      </div>
    );
  }
  return (
    <div className="rounded-control border-line bg-raised/40 mt-3 ml-5 space-y-3 border p-3">
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {option("all", "All projects I own, new ones too")}
        {option("selected", "Selected projects")}
        {isAdmin && option("instance", "Every project on this instance")}
      </div>
      {scope === "selected" && (
        <div className="space-y-2">
          <TextInput
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter projects"
            aria-label="Filter projects"
            className="text-caption h-8"
            {...noAutofill}
          />
          <ul className="max-h-56 space-y-1 overflow-y-auto">
            {shown.map((p) => (
              <li key={p.id}>
                <label className="flex cursor-pointer items-center gap-2 font-mono text-xs">
                  <input
                    type="checkbox"
                    checked={picked.has(p.id)}
                    onChange={(e) => {
                      const next = new Set(picked);
                      if (e.target.checked) next.add(p.id);
                      else next.delete(p.id);
                      setPicked(next);
                    }}
                    className="accent-accent"
                  />
                  {p.fullName}
                </label>
              </li>
            ))}
            {shown.length === 0 && (
              <li className="text-caption text-fg-subtle">
                No project matches.
              </li>
            )}
          </ul>
        </div>
      )}
      <FormError message={save.error?.message ?? ""} />
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="primary"
          onClick={() =>
            save.mutate({ id: runner.id, scope, repoIds: [...picked] })
          }
          disabled={save.isPending}
        >
          Save
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
