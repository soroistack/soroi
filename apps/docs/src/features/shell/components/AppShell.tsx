import { AppHeader } from "@soroi/ui";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import {
  finishIntro,
  openWorkspace,
  signOut,
} from "~/features/session/functions";
import { CommandPalette } from "~/features/shell/components/CommandPalette";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  return (
    <div className="flex h-dvh flex-col print:block print:h-auto">
      <AppHeader
        app="docs"
        domain={SOROI_DOMAIN}
        workspaces={{
          workspaces: session.workspaces,
          currentId: session.workspace?.id ?? null,
          onSwitch: openWorkspace,
          reloadTo: "/",
          itemNoun: { one: "document", other: "documents" },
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
      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto print:block print:overflow-visible">
        <Outlet />
      </main>
    </div>
  );
}
