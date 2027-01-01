import { AppHeader, NavLink, NavTab } from "@soroi/ui";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import {
  finishIntro,
  openWorkspace,
  signOut,
} from "~/features/session/functions";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

const PAGES = [
  ["/emails", "E-mails"],
  ["/domains", "Domains"],
  ["/keys", "API keys"],
  ["/suppression", "Suppression"],
  ["/webhooks", "Webhooks"],
] as const;

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  return (
    <div className="flex h-dvh flex-col">
      <AppHeader
        app="send"
        domain={SOROI_DOMAIN}
        workspaces={{
          workspaces: session.workspaces,
          currentId: session.workspace?.id ?? null,
          onSwitch: openWorkspace,
          reloadTo: "/",
        }}
        nav={PAGES.map(([to, label]) => (
          <NavLink key={to} to={to}>
            {label}
          </NavLink>
        ))}
        mobileNav={PAGES.map(([to, label]) => (
          <NavTab key={to} to={to}>
            {label}
          </NavTab>
        ))}
        user={session.user}
        onSignOut={signOut}
        intro={{
          firstOpen: session.user.firstOpen,
          home: "/emails",
          shot: landingShots.main,
          onDone: finishIntro,
        }}
      />
      <main data-private className="min-h-0 flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}
