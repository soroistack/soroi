import type { Viewer, WorkspaceRef } from "~/features/accounts/accounts";
import { AppHeader, NavLink, NavTab } from "@soroi/ui";
import { openWorkspace, signOut } from "~/features/accounts/session";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function TopBar({
  viewer,
  workspace,
  workspaces,
}: {
  viewer: Viewer;
  workspace: WorkspaceRef;
  workspaces: WorkspaceRef[];
}) {
  return (
    <AppHeader
      app="issues"
      domain={SOROI_DOMAIN}
      sticky
      workspaces={{
        workspaces,
        currentId: workspace.id,
        onSwitch: openWorkspace,
        reloadTo: "/",
      }}
      nav={
        <>
          <NavLink to="/" exact>
            Board
          </NavLink>
          <NavLink to="/settings">Settings</NavLink>
        </>
      }
      mobileNav={
        <>
          <NavTab to="/" exact>
            Board
          </NavTab>
          <NavTab to="/settings">Settings</NavTab>
        </>
      }
      user={viewer}
      onSignOut={signOut}
    />
  );
}
