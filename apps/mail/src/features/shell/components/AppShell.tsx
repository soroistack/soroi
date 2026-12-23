import { AppHeader, NavLink, NavTab } from "@soroi/ui";
import { useQuery } from "@tanstack/react-query";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { useLiveUpdates } from "~/features/live/use-live-updates";
import { openWorkspace, signOut } from "~/features/session/functions";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { useTRPC } from "~/platform/trpc-client";

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  const trpc = useTRPC();
  const { data: counts } = useQuery(trpc.threads.counts.queryOptions());
  useLiveUpdates();
  return (
    <div className="flex h-dvh flex-col">
      <AppHeader
        app="mail"
        domain={SOROI_DOMAIN}
        workspaces={{
          workspaces: session.workspaces,
          currentId: session.workspace?.id ?? null,
          onSwitch: openWorkspace,
          reloadTo: "/",
        }}
        nav={
          <>
            <NavLink to="/mail" count={counts?.unread ?? 0}>
              Mail
            </NavLink>
            <NavLink to="/settings">Settings</NavLink>
          </>
        }
        mobileNav={
          <>
            <NavTab to="/mail">Mail</NavTab>
            <NavTab to="/settings">Settings</NavTab>
          </>
        }
        user={session.user}
        onSignOut={signOut}
      />
      <main className="flex min-h-0 flex-1">
        <Outlet />
      </main>
    </div>
  );
}
