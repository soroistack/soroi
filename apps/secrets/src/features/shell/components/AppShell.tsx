import { AppHeader, NavLink, NavTab } from "@soroi/ui";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { MoveServerSealed } from "~/features/items/components/MoveServerSealed";
import { RelayAgent } from "~/features/relay/components/RelayAgent";
import { openWorkspace, signOut } from "~/features/session/functions";
import { CommandPalette } from "~/features/shell/components/CommandPalette";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  const isAdmin = session.role !== "member";
  return (
    <div className="flex h-dvh flex-col">
      <AppHeader
        app="secrets"
        domain={SOROI_DOMAIN}
        workspaces={{
          workspaces: session.workspaces,
          currentId: session.workspace?.id ?? null,
          onSwitch: openWorkspace,
          reloadTo: "/",
        }}
        nav={
          <>
            <NavLink to="/personal">Personal</NavLink>
            <NavLink to="/" exact>
              Projects
            </NavLink>
            <NavLink to="/people">People</NavLink>
            <NavLink to="/rotate" count={session.rotationCount}>
              Rotation
            </NavLink>
            {isAdmin ? <NavLink to="/activity">Activity</NavLink> : null}
          </>
        }
        mobileNav={
          <>
            <NavTab to="/personal">Personal</NavTab>
            <NavTab to="/" exact>
              Projects
            </NavTab>
            <NavTab to="/people">People</NavTab>
            <NavTab to="/rotate">Rotation</NavTab>
            {isAdmin ? <NavTab to="/activity">Activity</NavTab> : null}
          </>
        }
        actions={<CommandPalette />}
        user={session.user}
        onSignOut={signOut}
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <Outlet />
      </div>
      <RelayAgent />
      <MoveServerSealed />
    </div>
  );
}
