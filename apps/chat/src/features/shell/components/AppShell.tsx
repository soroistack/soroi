import { AppHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { IncomingCalls } from "~/features/calls/components/IncomingCalls";
import { Sidebar } from "~/features/channels/components/Sidebar";
import { homeChannel } from "~/features/channels/home-channel";
import { landingShots } from "~/features/landing/landing-shots";
import { useLiveUpdates } from "~/features/live/use-live-updates";
import { finishIntro, signOut } from "~/features/session/functions";
import { CommandPalette } from "~/features/shell/components/CommandPalette";
import { useHeaderWorkspaces } from "~/features/shell/components/use-header-workspaces";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { useTRPC } from "~/platform/trpc-client";

export function AppShell() {
  const trpc = useTRPC();
  const { session } = useRouteContext({ from: "/_app" });
  const workspaces = useHeaderWorkspaces();
  const { data } = useSuspenseQuery(trpc.channels.sidebar.queryOptions());
  const home = homeChannel(data.channels);
  useLiveUpdates();
  return (
    <div className="flex h-dvh flex-col">
      <AppHeader
        app="chat"
        domain={SOROI_DOMAIN}
        workspaces={workspaces}
        actions={<CommandPalette />}
        user={session.user}
        onSignOut={signOut}
        intro={{
          firstOpen: session.user.firstOpen,
          home: home && `/c/${home.id}`,
          shot: landingShots.main,
          onDone: finishIntro,
        }}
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
