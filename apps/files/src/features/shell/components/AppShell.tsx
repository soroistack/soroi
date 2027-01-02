import { AppHeader, NavLink } from "@soroi/ui";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import {
  finishIntro,
  openWorkspace,
  signOut,
} from "~/features/session/functions";
import { CommandPalette } from "~/features/shell/components/CommandPalette";
import { UploadTray } from "~/features/uploads/components/UploadTray";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

const nav = (
  <>
    <NavLink to="/" exact>
      My files
    </NavLink>
    <NavLink to="/shared">Shared with me</NavLink>
    <NavLink to="/documents">Docs and Sheets</NavLink>
    <NavLink to="/trash">Trash</NavLink>
  </>
);

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  return (
    <div className="flex h-dvh flex-col">
      <AppHeader
        app="files"
        domain={SOROI_DOMAIN}
        workspaces={{
          workspaces: session.workspaces,
          currentId: session.workspace?.id ?? null,
          onSwitch: openWorkspace,
          reloadTo: "/",
        }}
        nav={nav}
        mobileNav={nav}
        actions={<CommandPalette />}
        user={session.user}
        onSignOut={signOut}
        intro={{
          firstOpen: session.user.firstOpen,
          shot: landingShots.main,
          onDone: finishIntro,
        }}
      />
      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <Outlet />
      </main>
      <UploadTray />
    </div>
  );
}
