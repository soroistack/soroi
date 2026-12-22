import { AppHeader, NavTab, SuiteSwitcher } from "@soroi/ui";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { signOut, switchWorkspace } from "~/features/session/functions";
import { NavItem } from "~/features/shell/components/NavItem";
import { NAV_ITEMS } from "~/features/shell/nav-items";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader
        app="account"
        domain={SOROI_DOMAIN}
        sticky
        workspaces={{
          workspaces: session.workspaces,
          currentId: session.workspace?.id ?? null,
          onSwitch: (workspaceId) => switchWorkspace({ data: { workspaceId } }),
        }}
        mobileNav={NAV_ITEMS.map((item) => (
          <NavTab key={item.to} to={item.to} exact={item.to === "/"}>
            {item.label}
          </NavTab>
        ))}
        user={session.user}
        onSignOut={signOut}
      />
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
      <SuiteSwitcher
        current="account"
        domain={SOROI_DOMAIN}
        pinnedApps={session.user.pinnedApps}
      />
    </div>
  );
}
