import type { ComponentProps } from "react";
import { cn, inputClasses } from "@soroi/ui";
import { useProjects } from "~/features/projects/components/use-projects";

// Native select, grouped by client. Archived projects show only when the entry already has one.
export function ProjectSelect({
  value,
  onChange,
  className,
  ...props
}: Omit<ComponentProps<"select">, "value" | "onChange"> & {
  value: string | null;
  onChange: (projectId: string | null) => void;
}) {
  const { projects, clients } = useProjects();
  const usable = projects.filter((item) => !item.archived || item.id === value);
  const groups = [
    {
      label: "Internal",
      items: usable.filter((item) => !item.clientId),
    },
    ...clients.map((client) => ({
      label: client.name,
      items: usable.filter((item) => item.clientId === client.id),
    })),
  ].filter((group) => group.items.length > 0);
  return (
    <select
      value={value ?? ""}
      onChange={(event) => onChange(event.target.value || null)}
      className={cn(inputClasses, "h-10 cursor-pointer pr-8", className)}
      {...props}
    >
      <option value="">No project</option>
      {groups.map((group) => (
        <optgroup key={group.label} label={group.label}>
          {group.items.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
