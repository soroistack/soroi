import { WorkspaceSwitcher } from "@soroi/suite";
import { Link, Outlet, useRouteContext } from "@tanstack/react-router";
import { openWorkspace } from "~/features/session/functions";
import { CommandPalette } from "~/features/shell/components/CommandPalette";
import { Logo } from "~/features/shell/components/Logo";
import { NavItem } from "~/features/shell/components/NavItem";
import { UserMenu } from "~/features/shell/components/UserMenu";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  const isAdmin = session.role !== "member";
  return (
    <div className="flex h-dvh flex-col">
      <header className="border-line bg-canvas/80 z-40 shrink-0 border-b backdrop-blur-xl">
        <div className="flex h-14 items-center gap-3 px-4 sm:px-8">
          <Link
            to="/"
            className="rounded-control flex shrink-0 items-center gap-2.5"
          >
            <Logo />
            <span className="font-display text-base font-medium tracking-tight">
              Soroi Secrets
            </span>
          </Link>
          <span className="text-line-strong" aria-hidden>
            /
          </span>
          <WorkspaceSwitcher
            workspaces={session.workspaces}
            currentId={session.workspace?.id ?? null}
            domain={SOROI_DOMAIN}
            onSwitch={openWorkspace}
            reloadTo="/"
          />
          <nav className="ml-4 hidden items-center gap-1 md:flex">
            <NavItem to="/">Projects</NavItem>
            <NavItem to="/people">People</NavItem>
            <NavItem to="/rotate" count={session.rotationCount}>
              Rotation
            </NavItem>
            {isAdmin ? <NavItem to="/activity">Activity</NavItem> : null}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <CommandPalette />
            <UserMenu user={session.user} />
          </div>
        </div>
        <nav className="flex items-center gap-1 overflow-x-auto px-3 pb-2 md:hidden">
          <NavItem to="/">Projects</NavItem>
          <NavItem to="/people">People</NavItem>
          <NavItem to="/rotate" count={session.rotationCount}>
            Rotation
          </NavItem>
          {isAdmin ? <NavItem to="/activity">Activity</NavItem> : null}
        </nav>
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <Outlet />
      </div>
    </div>
  );
}
