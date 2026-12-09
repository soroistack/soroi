import { AppHeader } from "@soroi/ui";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { Sidebar } from "~/features/channels/components/Sidebar";
import { useLiveUpdates } from "~/features/live/use-live-updates";
import { openWorkspace, signOut } from "~/features/session/functions";
import { CommandPalette } from "~/features/shell/components/CommandPalette";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  useLiveUpdates();
  return (
    <div className="flex h-dvh flex-col">
      <AppHeader
        app="chat"
        domain={SOROI_DOMAIN}
        workspaces={{
          workspaces: session.workspaces,
          currentId: session.workspace?.id ?? null,
          onSwitch: openWorkspace,
          reloadTo: "/",
          itemNoun: { one: "unread chat", other: "unread chats" },
        }}
        actions={<CommandPalette />}
        user={session.user}
        onSignOut={signOut}
      />
      <div className="flex min-h-0 flex-1">
        <aside className="bg-surface/70 hidden w-64 shrink-0 flex-col overflow-y-auto md:flex">
          <Sidebar />
        </aside>
        <main className="relative flex min-w-0 flex-1 flex-col">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
