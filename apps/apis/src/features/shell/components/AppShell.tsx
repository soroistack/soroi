import { AppHeader, SuiteSwitcher } from "@soroi/ui";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { openWorkspace, signOut } from "~/features/session/functions";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader
        app="apis"
        domain={SOROI_DOMAIN}
        workspaces={{
          workspaces: session.workspaces,
          currentId: session.workspace?.id ?? null,
          onSwitch: openWorkspace,
          reloadTo: "/",
        }}
        user={session.user}
        onSignOut={signOut}
        sticky
      />
      <Outlet />
      <SuiteSwitcher
        current="apis"
        domain={SOROI_DOMAIN}
        pinnedApps={session.user.pinnedApps}
      />
    </div>
  );
}
