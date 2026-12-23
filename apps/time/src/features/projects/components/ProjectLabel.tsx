import { cn } from "@soroi/ui";
import { ProjectDot } from "~/features/projects/components/ProjectDot";
import { useProjects } from "~/features/projects/components/use-projects";

export function ProjectLabel({
  projectId,
  className,
}: {
  projectId: string | null;
  className?: string;
}) {
  const { projectOf } = useProjects();
  const project = projectOf(projectId);
  return (
    <span
      className={cn(
        "flex min-w-0 items-center gap-2 text-sm",
        project ? "text-fg-muted" : "text-fg-subtle",
        className,
      )}
    >
      <ProjectDot color={project?.color} />
      <span className="truncate">
        {project ? project.name : "No project"}
        {project?.clientName ? (
          <span className="text-fg-subtle"> · {project.clientName}</span>
        ) : null}
      </span>
    </span>
  );
}
