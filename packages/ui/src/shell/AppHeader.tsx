import type { MemberColorId } from "@soroi/suite";
import type { SuiteAppId, SuiteWorkspace } from "@soroi/suite";
import type { ReactNode } from "react";
import { appLogos, suiteApp } from "@soroi/suite";
import { Link } from "@tanstack/react-router";

import type { UserMenuItem } from "./user-menu-item";
import { cn } from "../class-names";
import { AppsMenu } from "./AppsMenu";
import { SuiteButton } from "./SuiteButton";
import { UserMenu } from "./UserMenu";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";

export type HeaderWorkspaces = {
  workspaces: SuiteWorkspace[];
  currentId: string | null;
  onSwitch: (workspaceId: string) => Promise<unknown>;
  reloadTo?: string;
};

// The top bar of every Soroi app: app switcher, app name, workspace, pages, then the person.
// `nav` holds NavLinks for wide screens, `mobileNav` holds NavTabs for a second row on small ones.
// `userMenuItems` adds the app's own entries to the avatar menu.
export function AppHeader({
  app,
  domain,
  workspaces,
  nav,
  mobileNav,
  actions,
  user,
  onSignOut,
  userMenuItems,
  sticky = false,
  className,
}: {
  app: SuiteAppId;
  domain: string;
  workspaces?: HeaderWorkspaces | null;
  nav?: ReactNode;
  mobileNav?: ReactNode;
  actions?: ReactNode;
  user?: {
    email: string;
    name: string | null;
    color?: MemberColorId | null;
  } | null;
  onSignOut?: () => Promise<unknown>;
  userMenuItems?: UserMenuItem[];
  sticky?: boolean;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "border-line bg-canvas/80 z-40 shrink-0 border-b backdrop-blur-xl",
        sticky && "sticky top-0",
        className,
      )}
    >
      <div className="flex h-14 items-center gap-2 px-3 sm:gap-3 sm:px-6">
        <SuiteButton />
        <Link
          to="/"
          className="rounded-control flex shrink-0 items-center gap-2.5"
        >
          <img src={appLogos[app]} alt="" className="size-6 rounded-md" />
          <span className="font-display hidden text-base font-medium tracking-tight sm:inline">
            Soroi {suiteApp(app).name}
          </span>
        </Link>
        {workspaces ? (
          <>
            <span className="text-line-strong hidden sm:inline" aria-hidden>
              /
            </span>
            <WorkspaceSwitcher
              workspaces={workspaces.workspaces}
              currentId={workspaces.currentId}
              domain={domain}
              onSwitch={workspaces.onSwitch}
              reloadTo={workspaces.reloadTo}
            />
          </>
        ) : null}
        {nav ? (
          <nav className="ml-2 hidden items-center gap-1 md:flex">{nav}</nav>
        ) : null}
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {actions}
          <AppsMenu current={app} domain={domain} />
          {user && onSignOut ? (
            <UserMenu
              user={user}
              domain={domain}
              onSignOut={onSignOut}
              items={userMenuItems}
            />
          ) : null}
        </div>
      </div>
      {mobileNav ? (
        <nav className="border-line flex overflow-x-auto border-t px-1 md:hidden">
          {mobileNav}
        </nav>
      ) : null}
    </header>
  );
}
