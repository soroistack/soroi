import { AppHeader } from "@soroi/ui";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { CalendarList } from "~/features/calendars/components/CalendarList";
import { openWorkspace, signOut } from "~/features/session/functions";
import { useTimeZoneCookie } from "~/features/session/use-time-zone-cookie";
import { CommandPalette } from "~/features/shell/components/CommandPalette";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  useTimeZoneCookie(session.timeZone);
  return (
    <div className="flex h-dvh flex-col">
      <AppHeader
        app="calendar"
        domain={SOROI_DOMAIN}
        workspaces={{
          workspaces: session.workspaces,
          currentId: session.workspace?.id ?? null,
          onSwitch: openWorkspace,
          reloadTo: "/",
        }}
        actions={<CommandPalette />}
        user={session.user}
        onSignOut={signOut}
      />
      <div className="flex min-h-0 flex-1">
        <aside className="border-line hidden w-64 shrink-0 overflow-y-auto border-r px-2 py-4 md:block">
          <CalendarList />
        </aside>
        <main className="flex min-w-0 flex-1 flex-col">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
