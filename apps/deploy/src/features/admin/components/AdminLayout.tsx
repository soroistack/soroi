import { Link, Outlet, useRouteContext } from "@tanstack/react-router";
import { DevBypassBanner } from "~/features/admin/components/DevBypassBanner";
import { useCan } from "~/features/admin/use-can";
import { cn } from "~/ui/class-names";

const linkClasses =
  "rounded-control px-3 py-2 text-sm text-fg-muted transition-colors hover:bg-raised/70 hover:text-fg";
const activeClasses = cn(linkClasses, "bg-raised text-fg");

export function AdminLayout() {
  const canViewProjects = useCan("projects.view");
  const canViewWorkspaces = useCan("workspaces.view");
  const canManageDomains = useCan("domains.manage");
  const canViewAudit = useCan("audit.view");
  const devBypass = useRouteContext({
    from: "/_app/admin",
    select: (context) => context.operatorAccess.devBypass,
  });

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-8 sm:px-8">
      {devBypass ? <DevBypassBanner /> : null}
      <nav
        aria-label="Superadmin console"
        className="border-line flex flex-wrap items-center gap-1 border-b pb-3"
      >
        <span className="font-display text-fg mr-3 text-sm font-medium tracking-tight">
          Superadmin
        </span>
        <Link
          to="/admin"
          activeOptions={{ exact: true }}
          className={linkClasses}
          activeProps={{ className: activeClasses }}
        >
          Overview
        </Link>
        {canViewWorkspaces ? (
          <Link
            to="/admin/workspaces"
            className={linkClasses}
            activeProps={{ className: activeClasses }}
          >
            Workspaces
          </Link>
        ) : null}
        {canViewProjects ? (
          <Link
            to="/admin/projects"
            className={linkClasses}
            activeProps={{ className: activeClasses }}
          >
            Projects
          </Link>
        ) : null}
        {canViewProjects ? (
          <Link
            to="/admin/backup-boxes"
            className={linkClasses}
            activeProps={{ className: activeClasses }}
          >
            Backup boxes
          </Link>
        ) : null}
        {canManageDomains ? (
          <Link
            to="/admin/domains"
            className={linkClasses}
            activeProps={{ className: activeClasses }}
          >
            Domains
          </Link>
        ) : null}
        {canViewAudit ? (
          <Link
            to="/admin/activity"
            className={linkClasses}
            activeProps={{ className: activeClasses }}
          >
            Activity
          </Link>
        ) : null}
      </nav>
      <Outlet />
    </div>
  );
}
