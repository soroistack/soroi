import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, Outlet, useLocation, useParams } from "@tanstack/react-router";
import { findGuide } from "~/features/docs/guides";
import { ProjectStatus } from "~/features/projects/components/ProjectStatus";
import { useTRPC } from "~/platform/trpc-client";
import { cn } from "~/ui/class-names";

const tabClasses =
  "relative flex h-10 shrink-0 items-center gap-2 px-1 text-sm text-fg-muted transition-colors hover:text-fg data-[status=active]:text-fg data-[status=active]:after:absolute data-[status=active]:after:inset-x-0 data-[status=active]:after:bottom-0 data-[status=active]:after:h-0.5 data-[status=active]:after:rounded-full data-[status=active]:after:bg-accent";

const activeTab =
  "text-fg after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:bg-accent";

function Count({ value, alert = false }: { value: number; alert?: boolean }) {
  return (
    <span
      className={cn(
        "rounded-chip text-2xs min-w-5 px-1.5 py-0.5 text-center font-mono tabular-nums",
        alert ? "bg-plasma/15 text-plasma" : "bg-raised text-fg-muted",
      )}
    >
      {value}
    </span>
  );
}

export function ProjectLayout() {
  const trpc = useTRPC();
  const { project: slug } = useParams({ from: "/_app/p/$project" });
  const { data: project } = useSuspenseQuery(
    trpc.projects.get.queryOptions({ project: slug }),
  );
  const params = { project: slug };
  const open = project.counts.new + project.counts.regressed;
  const onIssuePage = useLocation({
    select: (location) => location.pathname.includes("/issues/"),
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="bg-surface/60 shrink-0">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 pt-5 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <div className="flex min-w-0 items-baseline gap-3">
              <h1 className="font-display truncate text-xl font-medium tracking-tight">
                {project.name}
              </h1>
              <span className="text-caption text-fg-subtle shrink-0">
                {findGuide(project.platform)?.name ?? project.platform}
              </span>
            </div>
            <ProjectStatus
              project={slug}
              latest={project.latestEvent}
              now={project.now}
            />
          </div>
          <nav className="flex [scrollbar-width:none] gap-6 overflow-x-auto overflow-y-hidden">
            <Link
              to="/p/$project"
              params={params}
              activeOptions={{ exact: true, includeSearch: false }}
              className={cn(tabClasses, onIssuePage && activeTab)}
            >
              Issues
              <Count value={open} alert={project.counts.regressed > 0} />
            </Link>
            <Link
              to="/p/$project/reports"
              params={params}
              className={tabClasses}
            >
              Reports
              <Count value={project.reportCount} />
            </Link>
            <Link to="/p/$project/setup" params={params} className={tabClasses}>
              Setup
            </Link>
          </nav>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
