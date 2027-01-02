import { AppHeader, cn } from "@soroi/ui";
import { Outlet, useMatch } from "@tanstack/react-router";
import { IncomingCalls } from "~/features/calls/components/IncomingCalls";
import { landingShots } from "~/features/landing/landing-shots";
import { useLiveUpdates } from "~/features/live/use-live-updates";
import { ChatList } from "~/features/personal/components/ChatList";
import { useSession } from "~/features/session/components/use-session";
import { finishIntro, signOut } from "~/features/session/functions";
import { CommandPalette } from "~/features/shell/components/CommandPalette";
import { useHeaderWorkspaces } from "~/features/shell/components/use-header-workspaces";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function PersonalShell() {
  const session = useSession();
  const workspaces = useHeaderWorkspaces();
  // A phone shows the list or the chat, not both.
  const onList = Boolean(useMatch({ from: "/personal/", shouldThrow: false }));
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
          home: "/personal",
          shot: landingShots.main,
          onDone: finishIntro,
        }}
        className={onList ? undefined : "max-md:hidden"}
      />
      <div className="flex min-h-0 flex-1">
        <aside
          className={cn(
            "bg-surface min-h-0 w-full shrink-0 flex-col md:flex md:w-80 lg:w-96",
            onList ? "flex" : "hidden",
          )}
        >
          <ChatList />
        </aside>
        <main
          className={cn(
            "min-w-0 flex-1 flex-col md:flex",
            onList ? "hidden" : "flex",
          )}
        >
          <Outlet />
        </main>
      </div>
      <IncomingCalls />
    </div>
  );
}
