import { AppHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { IncomingCalls } from "~/features/calls/components/IncomingCalls";
import { Sidebar } from "~/features/channels/components/Sidebar";
import { useLiveUpdates } from "~/features/live/use-live-updates";
import { SpaceSwitch } from "~/features/personal/components/SpaceSwitch";
import { openWorkspace, signOut } from "~/features/session/functions";
import { CommandPalette } from "~/features/shell/components/CommandPalette";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { useTRPC } from "~/platform/trpc-client";

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  const trpc = useTRPC();
  const { data: unread } = useSuspenseQuery(
    trpc.channels.unreadByWorkspace.queryOptions(),
  );
  useLiveUpdates();
  return (
    <div className="flex h-dvh flex-col">
      <AppHeader
        app="chat"
        domain={SOROI_DOMAIN}
        workspaces={{
          workspaces: session.workspaces.map((workspace) => ({
            ...workspace,
            itemCount: unread[workspace.id] ?? 0,
          })),
          currentId: session.workspace?.id ?? null,
          onSwitch: openWorkspace,
          reloadTo: "/",
          itemNoun: { one: "unread chat", other: "unread chats" },
          alertElsewhere: true,
        }}
        mobileNav={
          session.workspace ? (
            <SpaceSwitch
              workspace={session.workspace}
              className="mx-2 my-1.5 flex-1"
            />
          ) : null
        }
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
      <IncomingCalls />
    </div>
  );
}
