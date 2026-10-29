import { Link, Outlet } from "@tanstack/react-router";
import { useCan } from "~/features/admin/use-can";
import { cn } from "~/ui/class-names";

const linkClasses =
  "rounded-control px-3 py-2 text-sm text-fg-muted transition-colors hover:bg-raised/70 hover:text-fg";

export function AdminLayout() {
  const canViewProjects = useCan("projects.view");
  const canViewWorkspaces = useCan("workspaces.view");

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-8 sm:px-8">
      <nav
        aria-label="Operator console"
        className="border-line flex flex-wrap items-center gap-1 border-b pb-3"
      >
        <span className="font-display text-fg mr-3 text-sm font-medium tracking-tight">
          Operator console
        </span>
        <Link
          to="/admin"
          activeOptions={{ exact: true }}
          className={linkClasses}
          activeProps={{ className: cn(linkClasses, "bg-raised text-fg") }}
        >
          Overview
        </Link>
        {canViewProjects ? (
          <Link
            to="/admin/projects"
            className={linkClasses}
            activeProps={{ className: cn(linkClasses, "bg-raised text-fg") }}
          >
            Projects
          </Link>
        ) : null}
        {canViewWorkspaces ? (
          <Link
            to="/admin/workspaces"
            className={linkClasses}
            activeProps={{ className: cn(linkClasses, "bg-raised text-fg") }}
          >
            Workspaces
          </Link>
        ) : null}
      </nav>
      <Outlet />
    </div>
  );
}
