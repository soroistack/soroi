import { AppHeader, NavLink, NavTab } from "@soroi/ui";
import { useQuery } from "@tanstack/react-query";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import {
  finishIntro,
  openWorkspace,
  signOut,
} from "~/features/session/functions";
import { CommandPalette } from "~/features/shell/components/CommandPalette";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { useTRPC } from "~/platform/trpc-client";

const WAITING_POLL_MS = 30_000;

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  const trpc = useTRPC();
  const waiting = useQuery({
    ...trpc.changes.waiting.queryOptions(),
    refetchInterval: WAITING_POLL_MS,
  });
  const pages = [
    { to: "/", label: "Campaigns", exact: true },
    { to: "/calendar", label: "Calendar" },
    { to: "/accounts", label: "Accounts" },
    { to: "/changes", label: "Changes", count: waiting.data?.length ?? 0 },
    { to: "/settings", label: "Settings" },
  ];
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader
        app="ads"
        domain={SOROI_DOMAIN}
        workspaces={{
          workspaces: session.workspaces,
          currentId: session.workspace?.id ?? null,
          onSwitch: openWorkspace,
          reloadTo: "/",
        }}
        nav={pages.map((page) => (
          <NavLink
            key={page.to}
            to={page.to}
            exact={page.exact}
            count={page.count}
          >
            {page.label}
          </NavLink>
        ))}
        mobileNav={pages.map((page) => (
          <NavTab key={page.to} to={page.to} exact={page.exact}>
            {page.label}
            {page.count ? ` (${page.count})` : ""}
          </NavTab>
        ))}
        actions={<CommandPalette pinnedApps={session.user.pinnedApps} />}
        user={session.user}
        onSignOut={signOut}
        intro={{
          firstOpen: session.user.firstOpen,
          home: "/",
          shot: landingShots.main,
          onDone: finishIntro,
        }}
        sticky
      />
      <main
        data-private
        className="mx-auto flex w-full max-w-5xl min-w-0 flex-1 flex-col gap-10 px-4 py-8 sm:px-6"
      >
        <Outlet />
      </main>
    </div>
  );
}
