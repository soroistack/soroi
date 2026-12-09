import { AppHeader } from "@soroi/ui";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { openWorkspace, signOut } from "~/features/accounts/session-guards";
import { accountUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function AppShell() {
  const { user, workspaces } = useRouteContext({ from: "/_app" });
  return (
    <div className="flex h-dvh flex-col">
      <AppHeader
        app="design"
        domain={SOROI_DOMAIN}
        workspaces={{
          workspaces,
          currentId: user.workspaceId,
          onSwitch: openWorkspace,
          reloadTo: "/",
          itemNoun: { one: "board", other: "boards" },
        }}
        actions={
          <a
            href={accountUrl("/agents")}
            className="text-fg-muted hover:text-fg text-sm"
          >
            AI agents
          </a>
        }
        user={user}
        onSignOut={signOut}
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <Outlet />
      </div>
    </div>
  );
}
