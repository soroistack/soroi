import { useMoment } from "~/features/clock/use-moment";
import { changeLabel } from "~/features/projects/change-label";
import { DeleteProject } from "~/features/projects/components/DeleteProject";
import { useProject } from "~/features/projects/components/use-project";
import { Overview } from "~/features/reference/components/Overview";

export function ProjectOverview() {
  const project = useProject();
  const moment = useMoment();
  return (
    <Overview
      base={{ kind: "team", projectId: project.id }}
      outline={project.outline}
      footer={
        <footer className="text-fg-subtle text-caption flex flex-wrap items-center justify-between gap-4">
          <span>Changed {changeLabel(project, moment(project.updatedAt))}</span>
          {project.canManage ? <DeleteProject project={project} /> : null}
        </footer>
      }
    />
  );
}
