import { AppHeader } from "@soroi/ui";
import { Outlet } from "@tanstack/react-router";
import { IncomingCalls } from "~/features/calls/components/IncomingCalls";
import { useLiveUpdates } from "~/features/live/use-live-updates";
import { PersonalSidebar } from "~/features/personal/components/PersonalSidebar";
import { SpaceContext } from "~/features/personal/components/space-context";
import { SpaceSwitch } from "~/features/personal/components/SpaceSwitch";
import { useSession } from "~/features/session/components/use-session";
import { signOut } from "~/features/session/functions";
import { CommandPalette } from "~/features/shell/components/CommandPalette";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

// The header has no workspace switcher here: personal chats belong to none.
export function PersonalShell() {
  const session = useSession();
  useLiveUpdates();
  return (
    <SpaceContext value="personal">
      <div className="flex h-dvh flex-col">
        <AppHeader
          app="chat"
          domain={SOROI_DOMAIN}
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
            <PersonalSidebar />
          </aside>
          <main className="relative flex min-w-0 flex-1 flex-col">
            <Outlet />
          </main>
        </div>
        <IncomingCalls />
      </div>
    </SpaceContext>
  );
}
