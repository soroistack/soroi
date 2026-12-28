import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";
import { Link } from "@tanstack/react-router";
import { findGuide } from "~/features/docs/guides";
import { Sparkline } from "~/ui/Sparkline";

type ProjectSummary = inferRouterOutputs<AppRouter>["projects"]["list"][number];

export function ProjectCard({ project }: { project: ProjectSummary }) {
  const open = project.counts.new + project.counts.regressed;
  return (
    <Link
      to="/p/$project"
      params={{ project: project.id }}
      className="rounded-panel border-line bg-surface hover:border-line-strong shadow-highlight flex flex-col gap-4 border p-5 transition-colors"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span className="font-medium">{project.name}</span>
          <span className="text-caption text-fg-subtle font-mono">
            {project.id} ·{" "}
            {findGuide(project.platform)?.name ?? project.platform}
          </span>
        </div>
        <Sparkline
          values={project.hourly}
          label={`${project.events24h} events in 24 hours`}
          className="w-28"
        />
      </div>
      <div className="text-caption flex flex-wrap gap-x-4 gap-y-1">
        <span>
          <span className="font-mono tabular-nums">{open}</span>{" "}
          <span className="text-fg-muted">open</span>
        </span>
        {project.counts.regressed > 0 ? (
          <span className="text-plasma">
            <span className="font-mono tabular-nums">
              {project.counts.regressed}
            </span>{" "}
            regressed
          </span>
        ) : null}
        <span className="text-fg-muted">
          <span className="text-fg font-mono tabular-nums">
            {project.events24h}
          </span>{" "}
          events in 24 h
        </span>
      </div>
    </Link>
  );
}
