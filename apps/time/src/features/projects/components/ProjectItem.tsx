import type { ProjectRow } from "~/features/projects/server/service";
import { useState } from "react";
import { Button, cn, inputClasses, Modal } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { Archive, ArchiveRestore, Pencil } from "lucide-react";
import { toast } from "sonner";
import { multiplierText, parseMultiplier } from "~/features/billing/billing";
import { useRefresh } from "~/features/entries/components/use-refresh";
import { ColorPicker } from "~/features/projects/components/ColorPicker";
import { ProjectDot } from "~/features/projects/components/ProjectDot";
import { useProjects } from "~/features/projects/components/use-projects";
import { useTRPC } from "~/platform/trpc-client";

export function ProjectItem({
  project,
  canEdit,
}: {
  project: ProjectRow;
  canEdit: boolean;
}) {
  const trpc = useTRPC();
  const refresh = useRefresh();
  const { clients } = useProjects();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(project.name);
  const [clientId, setClientId] = useState(project.clientId);
  const [color, setColor] = useState(project.color);
  const [multiplier, setMultiplier] = useState(
    multiplierText(project.billPercent ?? 100),
  );
  const billPercent = parseMultiplier(multiplier);
  const update = useMutation(
    trpc.projects.updateProject.mutationOptions({
      onSuccess: async () => {
        setEditing(false);
        await refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <li className="group flex items-center gap-3 px-4 py-2.5">
      <ProjectDot color={project.color} />
      <span
        className={cn(
          "min-w-0 flex-1 truncate text-sm",
          project.archived && "text-fg-subtle line-through",
        )}
      >
        {project.name}
      </span>
      {project.billPercent !== null && project.billPercent !== 100 ? (
        <span
          title="Billed hours per worked hour"
          className="text-fg-muted font-mono text-sm tabular-nums"
        >
          ×{multiplierText(project.billPercent)}
        </span>
      ) : null}
      {canEdit ? (
        <div className="flex gap-1 opacity-70 group-hover:opacity-100">
          {!project.archived ? (
            <Button
              size="icon"
              variant="ghost"
              aria-label={`Edit ${project.name}`}
              onClick={() => setEditing(true)}
            >
              <Pencil />
            </Button>
          ) : null}
          <Button
            size="icon"
            variant="ghost"
            aria-label={
              project.archived
                ? `Restore ${project.name}`
                : `Archive ${project.name}`
            }
            title={project.archived ? "Restore" : "Archive"}
            onClick={() =>
              update.mutate({
                projectId: project.id,
                archived: !project.archived,
              })
            }
          >
            {project.archived ? <ArchiveRestore /> : <Archive />}
          </Button>
        </div>
      ) : null}
      {editing ? (
        <Modal title="Edit project" onClose={() => setEditing(false)}>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (billPercent === null) return;
              update.mutate({
                projectId: project.id,
                name,
                clientId,
                color,
                billPercent,
              });
            }}
          >
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Name</span>
              <input
                autoFocus
                required
                value={name}
                maxLength={120}
                onChange={(event) => setName(event.target.value)}
                className={cn(inputClasses, "h-10")}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Client</span>
              <select
                value={clientId ?? ""}
                onChange={(event) => setClientId(event.target.value || null)}
                className={cn(inputClasses, "h-10 cursor-pointer")}
              >
                <option value="">No client (internal)</option>
                {clients
                  .filter((item) => !item.archived || item.id === clientId)
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Client multiplier</span>
              <input
                required
                inputMode="decimal"
                value={multiplier}
                onChange={(event) => setMultiplier(event.target.value)}
                aria-invalid={billPercent === null}
                className={cn(inputClasses, "h-10 w-28 font-mono")}
              />
              <span className="text-fg-subtle text-caption">
                {billPercent === null
                  ? "Use a number from 0.1 to 10, like 1.5."
                  : `1 hour of work is billed as ${multiplierText(billPercent)} h. The export shows billed hours.`}
              </span>
            </label>
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">Colour</span>
              <ColorPicker value={color} onChange={setColor} />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setEditing(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={update.isPending || billPercent === null}
              >
                Save
              </Button>
            </div>
          </form>
        </Modal>
      ) : null}
    </li>
  );
}
