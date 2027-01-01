import { AppHeader, NavLink, NavTab } from "@soroi/ui";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import { SearchBox } from "~/features/search/components/SearchBox";
import { finishIntro, signOut } from "~/features/session/functions";
import { useTimeZoneCookie } from "~/features/session/use-time-zone-cookie";
import { CommandPalette } from "~/features/shell/components/CommandPalette";
import { NAV_ITEMS } from "~/features/shell/nav-items";
import { DropZone } from "~/features/upload/components/DropZone";
import { UploadButton } from "~/features/upload/components/UploadButton";
import { UploadPanel } from "~/features/upload/components/UploadPanel";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  useTimeZoneCookie(session.timeZone);
  return (
    <div className="flex h-dvh flex-col">
      <AppHeader
        app="photos"
        domain={SOROI_DOMAIN}
        nav={NAV_ITEMS.map((item) => (
          <NavLink key={item.to} to={item.to} exact={item.exact}>
            {item.label}
          </NavLink>
        ))}
        mobileNav={NAV_ITEMS.map((item) => (
          <NavTab key={item.to} to={item.to} exact={item.exact}>
            {item.label}
          </NavTab>
        ))}
        actions={
          <>
            <SearchBox />
            <UploadButton />
            <CommandPalette pinnedApps={session.user.pinnedApps} />
          </>
        }
        user={session.user}
        onSignOut={signOut}
        intro={{
          firstOpen: session.user.firstOpen,
          shot: landingShots.main,
          onDone: finishIntro,
        }}
      />
      <main id="scroller" className="relative min-h-0 flex-1 overflow-y-auto">
        <Outlet />
      </main>
      <DropZone />
      <UploadPanel />
    </div>
  );
}
