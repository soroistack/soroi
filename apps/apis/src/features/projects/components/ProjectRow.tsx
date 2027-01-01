import type { listProjects } from "~/features/projects/server/service";
import { Link } from "@tanstack/react-router";
import { useMoment } from "~/features/clock/use-moment";
import { changeLabel } from "~/features/projects/change-label";
import { countLabel } from "~/features/projects/count-label";

export function ProjectRow({
  project,
}: {
  project: Awaited<ReturnType<typeof listProjects>>[number];
}) {
  const moment = useMoment();
  return (
    <li>
      <Link
        to="/p/$projectId"
        params={{ projectId: project.id }}
        className="hover:bg-raised rounded-panel flex flex-col gap-1 px-4 py-4 transition-colors duration-150"
      >
        <span className="flex items-baseline justify-between gap-4">
          <span className="text-base font-semibold wrap-anywhere">
            {project.name}
          </span>
          {project.published ? (
            <span className="text-accent text-caption shrink-0 font-medium">
              Public
            </span>
          ) : null}
        </span>
        {project.about ? (
          <span className="text-fg-muted line-clamp-2 text-sm">
            {project.about}
          </span>
        ) : null}
        <span className="text-fg-subtle text-caption">
          {countLabel(project.endpoints, "endpoint")}
          {project.flows > 0 ? `, ${countLabel(project.flows, "guide")}` : ""}.
          Changed {changeLabel(project, moment(project.updatedAt))}
        </span>
      </Link>
    </li>
  );
}
