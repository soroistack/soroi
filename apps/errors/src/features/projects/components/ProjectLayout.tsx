import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, Outlet, useLocation, useParams } from "@tanstack/react-router";
import { findGuide } from "~/features/docs/guides";
import { useTRPC } from "~/platform/trpc-client";
import { cn } from "~/ui/class-names";

const activeTab =
  "text-fg after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-accent";

const tabClasses =
  "relative flex h-11 items-center gap-2 px-1 text-sm text-fg-muted transition-colors hover:text-fg data-[status=active]:text-fg data-[status=active]:after:absolute data-[status=active]:after:inset-x-0 data-[status=active]:after:-bottom-px data-[status=active]:after:h-0.5 data-[status=active]:after:bg-accent";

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
      <div className="border-line shrink-0 border-b">
        <div className="flex flex-col gap-1 px-4 pt-5 sm:px-8">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <h1 className="font-display text-xl font-medium tracking-tight">
              {project.name}
            </h1>
            <span className="text-caption text-fg-subtle font-mono">
              {project.id} ·{" "}
              {findGuide(project.platform)?.name ?? project.platform}
            </span>
          </div>
          <nav className="-mb-px flex gap-6 overflow-x-auto">
            <Link
              to="/p/$project"
              params={params}
              activeOptions={{ exact: true, includeSearch: false }}
              className={cn(tabClasses, onIssuePage && activeTab)}
            >
              Issues
              <span
                className={cn(
                  "text-2xs font-mono",
                  project.counts.regressed > 0
                    ? "text-plasma"
                    : "text-fg-subtle",
                )}
              >
                {open}
              </span>
            </Link>
            <Link
              to="/p/$project/reports"
              params={params}
              className={tabClasses}
            >
              Reports
              <span className="text-2xs text-fg-subtle font-mono">
                {project.reportCount}
              </span>
            </Link>
            <Link to="/p/$project/setup" params={params} className={tabClasses}>
              Setup
            </Link>
          </nav>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <Outlet />
      </div>
    </div>
  );
}
