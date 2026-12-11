import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, Outlet, useParams } from "@tanstack/react-router";
import { useTRPC } from "~/platform/trpc-client";
import { cn } from "~/ui/class-names";

const tabClasses =
  "relative flex h-11 items-center gap-2 px-1 text-sm text-fg-muted transition-colors hover:text-fg data-[status=active]:text-fg data-[status=active]:after:absolute data-[status=active]:after:inset-x-0 data-[status=active]:after:bottom-0 data-[status=active]:after:h-0.5 data-[status=active]:after:bg-accent";

export function ProjectLayout() {
  const trpc = useTRPC();
  const { project: slug } = useParams({ from: "/_app/p/$project" });
  const { data: project } = useSuspenseQuery(
    trpc.projects.get.queryOptions({ project: slug }),
  );
  const params = { project: slug };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-line shrink-0 border-b">
        <div className="flex flex-col gap-1 px-4 pt-5 sm:px-8">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <h1 className="font-display text-xl font-medium tracking-tight">
              {project.name}
            </h1>
            <span className="text-caption text-fg-subtle font-mono">
              {project.stats.keys} keys ·{" "}
              {project.locales.map((locale) => locale.code).join(" ")}
            </span>
          </div>
          <nav className="-mb-px flex [scrollbar-width:none] gap-6 overflow-x-auto">
            <Link
              to="/p/$project"
              params={params}
              activeOptions={{ exact: true, includeSearch: false }}
              className={tabClasses}
            >
              Texts
            </Link>
            <Link
              to="/p/$project/changes"
              params={params}
              className={tabClasses}
            >
              Changes
              <span className="text-2xs text-fg-subtle font-mono">
                {project.changeCount}
              </span>
            </Link>
            <Link
              to="/p/$project/branches"
              params={params}
              className={tabClasses}
            >
              Branches
              <span
                className={cn(
                  "text-2xs font-mono",
                  project.stats.branches > 0 ? "text-plasma" : "text-fg-subtle",
                )}
              >
                {project.stats.branches}
              </span>
            </Link>
            <Link
              to="/p/$project/settings"
              params={params}
              className={tabClasses}
            >
              Settings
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
