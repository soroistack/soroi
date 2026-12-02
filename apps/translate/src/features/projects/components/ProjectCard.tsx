import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";
import { Link } from "@tanstack/react-router";
import { LocaleProgress } from "~/features/projects/components/LocaleProgress";
import { Badge } from "~/ui/Badge";
import { formatTime } from "~/ui/format-time";

type ProjectSummary = inferRouterOutputs<AppRouter>["projects"]["list"][number];

export function ProjectCard({ project }: { project: ProjectSummary }) {
  return (
    <Link
      to="/p/$project"
      params={{ project: project.slug }}
      className="rounded-panel border-line bg-surface shadow-highlight hover:border-accent/40 flex h-full flex-col gap-4 border p-5 transition-colors"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span className="font-display text-lg font-medium tracking-tight">
            {project.name}
          </span>
          <span className="text-caption text-fg-subtle font-mono">
            {project.slug}
          </span>
        </div>
        {project.stats.branches > 0 ? (
          <Badge tone="branch">
            {project.stats.branches}{" "}
            {project.stats.branches === 1 ? "branch" : "branches"}
          </Badge>
        ) : null}
      </div>
      <LocaleProgress
        locales={project.locales}
        keys={project.stats.keys}
        filled={project.stats.filled}
      />
      <p className="text-caption text-fg-subtle mt-auto">
        {project.stats.keys} keys
        {project.lastChangeAt
          ? ` · last change ${formatTime(project.lastChangeAt)}`
          : " · no changes yet"}
      </p>
    </Link>
  );
}
