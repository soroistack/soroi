import { AppHeader, NavLink, NavTab } from "@soroi/ui";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { signOut } from "~/features/session/sign-out";
import { openWorkspace } from "~/features/session/switch-workspace";
import { accountUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function AppShell() {
  const { viewer } = useRouteContext({ from: "/_app" });
  return (
    <div className="flex h-dvh flex-col">
      <AppHeader
        app="errors"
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
        nav={
          <>
            <NavLink to="/" exact>
              Errors
            </NavLink>
            <NavLink to="/projects">Projects</NavLink>
            <NavLink to="/docs">Docs</NavLink>
          </>
        }
        mobileNav={
          <>
            <NavTab to="/" exact>
              Errors
            </NavTab>
            <NavTab to="/projects">Projects</NavTab>
            <NavTab to="/docs">Docs</NavTab>
          </>
        }
        actions={
          viewer ? null : (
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
            ? { email: viewer.email, name: null, color: viewer.color }
            : null
        }
        onSignOut={signOut}
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <Outlet />
      </div>
    </div>
  );
}
