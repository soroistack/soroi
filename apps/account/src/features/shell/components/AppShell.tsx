import { appLogos, SuiteButton, SuiteSwitcher } from "@soroi/suite";
import { Link, Outlet, useRouteContext } from "@tanstack/react-router";
import { NavItem } from "~/features/shell/components/NavItem";
import { UserMenu } from "~/features/shell/components/UserMenu";
import { WorkspaceSwitcher } from "~/features/shell/components/WorkspaceSwitcher";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  return (
    <div className="flex h-dvh flex-col">
      <header className="border-line bg-canvas/80 z-40 shrink-0 border-b backdrop-blur-xl">
        <div className="flex h-14 items-center gap-3 px-4 sm:px-8">
          <SuiteButton />
          <Link
            to="/"
            className="rounded-control flex shrink-0 items-center gap-2.5"
          >
            <img src={appLogos.account} alt="" className="size-6 rounded-md" />
            <span className="font-display text-base font-medium tracking-tight">
              Soroi Account
            </span>
          </Link>
          <span className="text-line-strong" aria-hidden>
            /
          </span>
          <WorkspaceSwitcher session={session} />
          <nav className="ml-4 hidden items-center gap-1 md:flex">
            <NavItem to="/">Apps</NavItem>
            <NavItem to="/people">People</NavItem>
            <NavItem to="/security">Security</NavItem>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <UserMenu user={session.user} />
          </div>
        </div>
        <nav className="flex items-center gap-1 overflow-x-auto px-3 pb-2 md:hidden">
          <NavItem to="/">Apps</NavItem>
          <NavItem to="/people">People</NavItem>
          <NavItem to="/security">Security</NavItem>
        </nav>
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <Outlet />
      </div>
      <SuiteSwitcher current="account" domain={SOROI_DOMAIN} />
    </div>
  );
}
