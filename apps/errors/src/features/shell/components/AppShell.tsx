import { SuiteButton, WorkspaceSwitcher } from "@soroi/suite";
import { Link, Outlet, useRouteContext } from "@tanstack/react-router";
import { openWorkspace } from "~/features/session/switch-workspace";
import { Logo } from "~/features/shell/components/Logo";
import { accountUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function AppShell() {
  const { viewer } = useRouteContext({ from: "/_app" });
  return (
    <div className="flex h-dvh flex-col">
      <header className="border-line bg-canvas/80 z-40 shrink-0 border-b backdrop-blur-xl">
        <div className="flex h-14 items-center gap-3 px-4 sm:px-8">
          <SuiteButton />
          <Link
            to="/"
            className="rounded-control flex shrink-0 items-center gap-2.5"
          >
            <Logo />
            <span className="font-display text-base font-medium tracking-tight">
              Soroi Errors
            </span>
          </Link>
          {viewer ? (
            <WorkspaceSwitcher
              workspaces={viewer.workspaces}
              currentId={viewer.workspaceId}
              domain={SOROI_DOMAIN}
              onSwitch={openWorkspace}
              reloadTo="/"
            />
          ) : null}
          <nav className="ml-auto flex items-center gap-1">
            <Link
              to="/"
              activeOptions={{ exact: true }}
              className="rounded-control text-fg-muted hover:text-fg data-[status=active]:text-fg px-3 py-1.5 text-sm transition-colors"
            >
              Projects
            </Link>
            <Link
              to="/docs"
              className="rounded-control text-fg-muted hover:text-fg data-[status=active]:text-fg px-3 py-1.5 text-sm transition-colors"
            >
              Docs
            </Link>
            {viewer ? null : (
              <a
                href={accountUrl("/login")}
                className="rounded-control text-fg-muted hover:text-fg px-3 py-1.5 text-sm transition-colors"
              >
                Log in
              </a>
            )}
          </nav>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <Outlet />
      </div>
    </div>
  );
}
