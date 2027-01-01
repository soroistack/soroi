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
import { accountUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { useTRPC } from "~/platform/trpc-client";

const WAITING_POLL_MS = 30_000;

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  const trpc = useTRPC();
  const { data: waiting } = useQuery({
    ...trpc.social.waiting.queryOptions(),
    refetchInterval: WAITING_POLL_MS,
  });
  const count = waiting?.length ?? 0;
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader
        app="posts"
        domain={SOROI_DOMAIN}
        sticky
        workspaces={{
          workspaces: session.workspaces,
          currentId: session.workspace?.id ?? null,
          onSwitch: openWorkspace,
          reloadTo: "/",
          itemNoun: { one: "post", other: "posts" },
        }}
        nav={
          <>
            <NavLink to="/" exact>
              Posts
            </NavLink>
            <NavLink to="/social" count={count}>
              Social
            </NavLink>
            <NavLink to="/languages">Design languages</NavLink>
            <NavLink to="/settings">Settings</NavLink>
            <NavLink to={accountUrl("/agents")}>AI agents</NavLink>
          </>
        }
        mobileNav={
          <>
            <NavTab to="/" exact>
              Posts
            </NavTab>
            <NavTab to="/social">Social{count ? ` (${count})` : ""}</NavTab>
            <NavTab to="/languages">Design languages</NavTab>
            <NavTab to="/settings">Settings</NavTab>
            <NavTab to={accountUrl("/agents")}>AI agents</NavTab>
          </>
        }
        actions={<CommandPalette />}
        user={session.user}
        onSignOut={signOut}
        intro={{
          firstOpen: session.user.firstOpen,
          shot: landingShots.main,
          onDone: finishIntro,
        }}
      />
      <main className="flex min-w-0 flex-1 flex-col">
        <Outlet />
      </main>
    </div>
  );
}
