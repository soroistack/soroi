import type { Viewer, WorkspaceRef } from "~/features/accounts/accounts";
import { AppHeader, NavLink, NavTab } from "@soroi/ui";
import {
  finishIntro,
  openWorkspace,
  signOut,
} from "~/features/accounts/session";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function TopBar({
  viewer,
  workspace,
  workspaces,
}: {
  viewer: Viewer;
  workspace: WorkspaceRef;
  workspaces: (WorkspaceRef & { itemCount: number })[];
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
        itemNoun: { one: "open issue", other: "open issues" },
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
      user={{ ...viewer, pinnedApps: viewer.pinnedApps ?? [] }}
      onSignOut={signOut}
      intro={{
        firstOpen: viewer.firstOpen ?? false,
        shot: landingShots.main,
        onDone: finishIntro,
      }}
    />
  );
}
