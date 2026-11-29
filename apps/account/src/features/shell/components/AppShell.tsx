import {
  appLogos,
  SuiteButton,
  SuiteSwitcher,
  WorkspaceSwitcher,
} from "@soroi/suite";
import { Link, Outlet, useRouteContext } from "@tanstack/react-router";
import { switchWorkspace } from "~/features/session/functions";
import { MobileTab } from "~/features/shell/components/MobileTab";
import { NavItem } from "~/features/shell/components/NavItem";
import { UserMenu } from "~/features/shell/components/UserMenu";
import { NAV_ITEMS } from "~/features/shell/nav-items";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-line bg-canvas/80 sticky top-0 z-40 shrink-0 border-b backdrop-blur-xl">
        <div className="flex h-14 items-center gap-2 px-3 sm:gap-3 sm:px-6">
          <SuiteButton />
          <Link
            to="/"
            className="rounded-control flex shrink-0 items-center gap-2.5"
          >
            <img src={appLogos.account} alt="" className="size-6 rounded-md" />
            <span className="font-display hidden text-base font-medium tracking-tight sm:inline">
              Soroi Account
            </span>
          </Link>
          <span className="text-line-strong" aria-hidden>
            /
          </span>
          <WorkspaceSwitcher
            workspaces={session.workspaces}
            currentId={session.workspace?.id ?? null}
            domain={SOROI_DOMAIN}
            onSwitch={(workspaceId) =>
              switchWorkspace({ data: { workspaceId } })
            }
          />
          <div className="ml-auto flex shrink-0 items-center">
            <UserMenu user={session.user} />
          </div>
        </div>
        <nav
          aria-label="Account"
          className="border-line flex overflow-x-auto border-t px-1 md:hidden"
        >
          {NAV_ITEMS.map((item) => (
            <MobileTab key={item.to} to={item.to} label={item.label} />
          ))}
        </nav>
      </header>
      <div className="flex flex-1">
        <aside className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-60 shrink-0 flex-col overflow-y-auto px-3 py-6 md:flex">
          <nav aria-label="Account" className="flex flex-col gap-0.5">
            {NAV_ITEMS.map((item) => (
              <NavItem key={item.to} {...item} />
            ))}
          </nav>
        </aside>
        <div className="border-line flex min-w-0 flex-1 flex-col md:border-l">
          <Outlet />
        </div>
      </div>
      <SuiteSwitcher current="account" domain={SOROI_DOMAIN} />
    </div>
  );
}
