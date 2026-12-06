import { AppHeader, NavLink, NavTab } from "@soroi/ui";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { openWorkspace, signOut } from "~/features/session/functions";
import { CommandPalette } from "~/features/shell/components/CommandPalette";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  return (
    <div className="flex h-dvh flex-col">
      <AppHeader
        app="split"
        domain={SOROI_DOMAIN}
        workspaces={{
          workspaces: session.workspaces,
          currentId: session.workspace?.id ?? null,
          onSwitch: openWorkspace,
          reloadTo: "/",
        }}
        nav={
          <>
            <NavLink to="/" exact>
              Groups
            </NavLink>
            <NavLink to="/activity">Activity</NavLink>
          </>
        }
        mobileNav={
          <>
            <NavTab to="/" exact>
              Groups
            </NavTab>
            <NavTab to="/activity">Activity</NavTab>
          </>
        }
        actions={<CommandPalette />}
        user={session.user}
        onSignOut={signOut}
      />
      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Outlet />
      </main>
    </div>
  );
}
