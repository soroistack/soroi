import { AppHeader, NavLink, NavTab } from "@soroi/ui";
import { useQuery } from "@tanstack/react-query";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import { useLiveUpdates } from "~/features/live/use-live-updates";
import {
  finishIntro,
  openWorkspace,
  signOut,
} from "~/features/session/functions";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { useTRPC } from "~/platform/trpc-client";

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  const trpc = useTRPC();
  const { data: counts } = useQuery(trpc.conversations.counts.queryOptions());
  useLiveUpdates();
  return (
    <div className="flex h-dvh flex-col">
      <AppHeader
        app="support"
        domain={SOROI_DOMAIN}
        workspaces={{
          workspaces: session.workspaces,
          currentId: session.workspace?.id ?? null,
          onSwitch: openWorkspace,
          reloadTo: "/",
        }}
        nav={
          <>
            <NavLink to="/inbox" count={counts?.waiting ?? 0}>
              Inbox
            </NavLink>
            <NavLink to="/settings">Settings</NavLink>
          </>
        }
        mobileNav={
          <>
            <NavTab to="/inbox">Inbox</NavTab>
            <NavTab to="/settings">Settings</NavTab>
          </>
        }
        user={session.user}
        onSignOut={signOut}
        intro={{
          firstOpen: session.user.firstOpen,
          home: "/inbox?status=open&assignee=all",
          shot: landingShots.main,
          onDone: finishIntro,
        }}
      />
      <main data-private className="flex min-h-0 flex-1">
        <Outlet />
      </main>
    </div>
  );
}
