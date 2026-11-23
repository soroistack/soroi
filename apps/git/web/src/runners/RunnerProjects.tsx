import { useState } from "react";
import { api } from "../app/api";
import { refresh } from "../app/router";
import type { ProjectRef, Runner } from "../app/types";
import { Button } from "../ui/Button";
import { FormError } from "../ui/FormError";
import { noAutofill } from "../ui/noAutofill";
import { TextInput } from "../ui/TextInput";
import { useAction } from "../ui/useAction";

type Props = { runner: Runner; projects: ProjectRef[]; isAdmin: boolean };

function summary(r: Runner) {
  if (r.scope === "instance") return "Every project on this instance";
  if (r.scope === "all") return "All your projects, new ones too";
  if (r.projects.length === 0) return "No projects yet";
  return r.projects.map((p) => p.fullName).join(", ");
}

// RunnerProjects shows which projects a runner builds and lets its owner change them.
export function RunnerProjects({ runner, projects, isAdmin }: Props) {
  const [editing, setEditing] = useState(false);
  const [scope, setScope] = useState(runner.scope);
  const [picked, setPicked] = useState(() => new Set(runner.projects.map((p) => p.id)));
  const [filter, setFilter] = useState("");
  const save = useAction(async () => {
    await api("PUT", `/api/runners/${runner.id}/projects`, { scope, repoIds: [...picked] });
    setEditing(false);
    await refresh();
  });
  const shown = projects.filter((p) => p.fullName.toLowerCase().includes(filter.toLowerCase()));
  const option = (value: Runner["scope"], label: string) => (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input type="radio" name={`scope-${runner.id}`} checked={scope === value} onChange={() => setScope(value)} className="accent-accent" />
      {label}
    </label>
  );

  if (!editing) {
    return (
      <div className="mt-2 ml-5 flex flex-wrap items-center gap-2 text-caption">
        <span className="text-fg-muted">Projects:</span>
        <span className="min-w-0 truncate text-fg">{summary(runner)}</span>
        <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
          Change
        </Button>
      </div>
    );
  }
  return (
    <div className="mt-3 ml-5 space-y-3 rounded-control border border-line bg-raised/40 p-3">
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {option("all", "All my projects, new ones too")}
        {option("selected", "Selected projects")}
        {isAdmin && option("instance", "Every project on this instance")}
      </div>
      {scope === "selected" && (
        <div className="space-y-2">
          <TextInput value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter projects" className="h-8 text-caption" {...noAutofill} />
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
            {shown.length === 0 && <li className="text-caption text-fg-subtle">No project matches.</li>}
          </ul>
        </div>
      )}
      <FormError message={save.error} />
      <div className="flex gap-2">
        <Button size="sm" variant="primary" onClick={() => save.run()} disabled={save.busy}>
          Save
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
