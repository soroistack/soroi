import { AppHeader, NavLink, NavTab } from "@soroi/ui";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { openWorkspace, signOut } from "~/features/session/functions";
import { CommandPalette } from "~/features/shell/components/CommandPalette";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

const PAGES = [
  { to: "/", label: "Monitors", exact: true },
  { to: "/incidents", label: "Incidents" },
  { to: "/pages", label: "Status pages" },
];

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader
        app="status"
        domain={SOROI_DOMAIN}
        workspaces={{
          workspaces: session.workspaces,
          currentId: session.workspace?.id ?? null,
          onSwitch: openWorkspace,
          reloadTo: "/",
          itemNoun: { one: "monitor", other: "monitors" },
        }}
        nav={PAGES.map((page) => (
          <NavLink key={page.to} to={page.to} exact={page.exact}>
            {page.label}
          </NavLink>
        ))}
        mobileNav={PAGES.map((page) => (
          <NavTab key={page.to} to={page.to} exact={page.exact}>
            {page.label}
          </NavTab>
        ))}
        actions={<CommandPalette />}
        user={session.user}
        onSignOut={signOut}
        sticky
      />
      <main className="mx-auto flex w-full max-w-5xl min-w-0 flex-1 flex-col gap-8 px-4 py-8 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}
