import { AppHeader } from "@soroi/ui";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import { PageSidebar } from "~/features/pages/components/PageSidebar";
import {
  finishIntro,
  openWorkspace,
  signOut,
} from "~/features/session/functions";
import { useTimeZoneCookie } from "~/features/session/use-time-zone-cookie";
import { CommandPalette } from "~/features/shell/components/CommandPalette";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  useTimeZoneCookie(session.timeZone);
  return (
    <div className="flex h-dvh flex-col">
      <AppHeader
        app="notes"
        domain={SOROI_DOMAIN}
        workspaces={{
          workspaces: session.workspaces,
          currentId: session.workspace?.id ?? null,
          onSwitch: openWorkspace,
          reloadTo: "/",
          itemNoun: { one: "page", other: "pages" },
        }}
        actions={<CommandPalette />}
        user={session.user}
        onSignOut={signOut}
        intro={{
          firstOpen: session.user.firstOpen,
          shot: landingShots.main,
          onDone: finishIntro,
        }}
      />
      <div className="flex min-h-0 flex-1">
        <PageSidebar />
        <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
