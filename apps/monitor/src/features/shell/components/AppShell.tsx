import { AppHeader, NavLink, NavTab } from "@soroi/ui";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import { finishIntro } from "~/features/session/finish-intro";
import { signOut } from "~/features/session/sign-out";
import { openWorkspace } from "~/features/session/switch-workspace";
import { CommandPalette } from "~/features/shell/components/CommandPalette";
import { accountUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

const PAGES = [
  { to: "/", label: "Errors", exact: true },
  { to: "/projects", label: "Projects" },
  { to: "/monitors", label: "Monitors" },
  { to: "/incidents", label: "Incidents" },
  { to: "/pages", label: "Status pages" },
  { to: "/docs", label: "Docs" },
];

export function AppShell() {
  const { viewer } = useRouteContext({ from: "/_app" });
  return (
    <div className="flex h-dvh flex-col">
      <AppHeader
        app="monitor"
        domain={SOROI_DOMAIN}
        workspaces={
          viewer
            ? {
                workspaces: viewer.workspaces,
                currentId: viewer.workspaceId,
                onSwitch: openWorkspace,
                reloadTo: "/",
                itemNoun: { one: "project", other: "projects" },
              }
            : null
        }
        nav={PAGES.map((page) => (
          <NavLink key={page.to} to={page.to} exact={page.exact}>
            {page.label}
          </NavLink>
        ))}
        mobileNav={PAGES.map((page) => (
          <NavTab key={page.to} to={page.to} exact={page.exact}>
            {page.label}
          </NavTab>
        ))}
        actions={
          viewer ? (
            <CommandPalette pinnedApps={viewer.pinnedApps} />
          ) : (
            <a
              href={accountUrl("/login")}
              className="rounded-control text-fg-muted hover:text-fg px-3 py-1.5 text-sm transition-colors"
            >
              Log in
            </a>
          )
        }
        user={
          viewer
            ? {
                email: viewer.email,
                name: null,
                color: viewer.color,
                pinnedApps: viewer.pinnedApps,
              }
            : null
        }
        onSignOut={signOut}
        intro={{
          firstOpen: viewer?.firstOpen ?? false,
          shot: landingShots.main,
          onDone: finishIntro,
        }}
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <Outlet />
      </div>
    </div>
  );
}
