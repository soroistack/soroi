import { AppHeader, NavLink, NavTab } from "@soroi/ui";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import { finishIntro, signOut } from "~/features/session/functions";
import { CommandPalette } from "~/features/shell/components/CommandPalette";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  return (
    <div className="flex h-dvh flex-col">
      <AppHeader
        app="split"
        domain={SOROI_DOMAIN}
        nav={
          <>
            <NavLink to="/" exact>
              Groups
            </NavLink>
            <NavLink to="/activity">Activity</NavLink>
            <NavLink to="/details">Payment details</NavLink>
          </>
        }
        mobileNav={
          <>
            <NavTab to="/" exact>
              Groups
            </NavTab>
            <NavTab to="/activity">Activity</NavTab>
            <NavTab to="/details">Get paid</NavTab>
          </>
        }
        actions={<CommandPalette pinnedApps={session.user.pinnedApps} />}
        user={session.user}
        onSignOut={signOut}
        intro={{
          firstOpen: session.user.firstOpen,
          shot: landingShots.main,
          onDone: finishIntro,
        }}
      />
      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Outlet />
      </main>
    </div>
  );
}
