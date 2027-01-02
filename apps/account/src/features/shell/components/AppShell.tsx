import { AppHeader, NavTab, SuiteSwitcher } from "@soroi/ui";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { canSeeBilling } from "~/features/billing/billing";
import { signOut, switchWorkspace } from "~/features/session/functions";
import { NavItem } from "~/features/shell/components/NavItem";
import { BILLING_NAV_ITEM, NAV_ITEMS } from "~/features/shell/nav-items";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  const navItems = canSeeBilling(session.role)
    ? [...NAV_ITEMS, BILLING_NAV_ITEM]
    : NAV_ITEMS;
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader
        app="account"
        domain={SOROI_DOMAIN}
        sticky
        className="print:hidden"
        workspaces={{
          workspaces: session.workspaces,
          currentId: session.workspace?.id ?? null,
          onSwitch: (workspaceId) => switchWorkspace({ data: { workspaceId } }),
        }}
        mobileNav={navItems.map((item) => (
          <NavTab key={item.to} to={item.to} exact={item.to === "/"}>
            {item.label}
          </NavTab>
        ))}
        user={session.user}
        onSignOut={signOut}
      />
      <div className="flex flex-1">
        <aside className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-60 shrink-0 flex-col overflow-y-auto px-3 py-6 md:flex print:hidden">
          <nav aria-label="Account" className="flex flex-col gap-0.5">
            {navItems.map((item) => (
              <NavItem key={item.to} {...item} />
            ))}
          </nav>
        </aside>
        <div className="border-line flex min-w-0 flex-1 flex-col md:border-l print:border-0">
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
