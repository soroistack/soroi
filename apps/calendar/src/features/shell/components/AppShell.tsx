import { useEffect } from "react";
import { AppHeader, cn } from "@soroi/ui";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { CalendarList } from "~/features/calendars/components/CalendarList";
import { landingShots } from "~/features/landing/landing-shots";
import { finishIntro, signOut } from "~/features/session/functions";
import { useTimeZoneCookie } from "~/features/session/use-time-zone-cookie";
import { CommandPalette } from "~/features/shell/components/CommandPalette";
import { useSideArea } from "~/features/shell/components/use-side-area";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  useTimeZoneCookie(session.timeZone);
  const side = useSideArea();

  // S hides or shows the side area on every page. It stays quiet while a dialog or a field is open.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key.toLowerCase() !== "s") return;
      const target = event.target as HTMLElement;
      if (
        target.closest("input, textarea, select, [contenteditable]") ||
        document.querySelector("[role=dialog]")
      )
        return;
      event.preventDefault();
      side.toggle();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="flex h-dvh flex-col">
      <AppHeader
        app="calendar"
        domain={SOROI_DOMAIN}
        actions={<CommandPalette pinnedApps={session.user.pinnedApps} />}
        user={session.user}
        onSignOut={signOut}
        intro={{
          firstOpen: session.user.firstOpen,
          shot: landingShots.main,
          onDone: finishIntro,
        }}
      />
      <div className="flex min-h-0 flex-1">
        <aside
          className={cn(
            "border-line bg-canvas hidden w-64 shrink-0 overflow-y-auto border-r px-2 py-4",
            !side.hidden && "md:block",
          )}
        >
          <CalendarList />
        </aside>
        <main className="flex min-w-0 flex-1 flex-col">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
