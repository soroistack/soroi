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

const NOTICE_POLL_MS = 60_000;

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  const trpc = useTRPC();
  const unread = useQuery({
    ...trpc.questions.unread.queryOptions(),
    refetchInterval: NOTICE_POLL_MS,
  });
  const pages = [
    { to: "/", label: "Timer", exact: true },
    ...(session.isAdmin
      ? [
          { to: "/team", label: "Team" },
          { to: "/export", label: "Export" },
          { to: "/cleanup", label: "Clean up" },
        ]
      : []),
    { to: "/projects", label: "Projects" },
    { to: "/questions", label: "Questions", count: unread.data ?? 0 },
    ...(session.isAdmin ? [{ to: "/settings", label: "Settings" }] : []),
  ];
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader
        app="time"
        domain={SOROI_DOMAIN}
        workspaces={{
          workspaces: session.workspaces,
          currentId: session.workspace?.id ?? null,
          onSwitch: openWorkspace,
          reloadTo: "/",
          itemNoun: { one: "project", other: "projects" },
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
          shot: landingShots.main,
          onDone: finishIntro,
        }}
        sticky
      />
      <main className="mx-auto flex w-full max-w-5xl min-w-0 flex-1 flex-col gap-8 px-4 py-8 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}
