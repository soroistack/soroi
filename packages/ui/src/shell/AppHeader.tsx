import type { MemberColorId } from "@soroi/suite";
import type { SuiteAppId, SuiteWorkspace } from "@soroi/suite";
import type { ReactNode } from "react";
import { appLogos, suiteApp } from "@soroi/suite";
import { canAskQuestions, openSupportChat } from "@soroi/suite/support-chat";
import { feedbackKinds } from "@soroi/suite/telemetry";
import { Link } from "@tanstack/react-router";
import { Bug, LifeBuoy, MessageSquarePlus } from "lucide-react";
import { useState } from "react";

import type { LandingShot } from "../landing/landing-shot";
import type { UserMenuItem } from "./user-menu-item";
import type { WorkspaceItemNoun } from "./workspace-items";
import { cn } from "../class-names";
import { landingContent } from "../landing/landing-content";
import { AppIntro } from "./AppIntro";
import { AppsMenu } from "./AppsMenu";
import { ReportBugDialog } from "./ReportBugDialog";
import { SuiteButton } from "./SuiteButton";
import { UserMenu } from "./UserMenu";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";

export type HeaderWorkspaces = {
  workspaces: SuiteWorkspace[];
  currentId: string | null;
  onSwitch: (workspaceId: string) => Promise<unknown>;
  reloadTo?: string | ((workspaceId: string) => string);
  // Names what `itemCount` counts in this app, like { one: "open issue", other: "open issues" }.
  itemNoun?: WorkspaceItemNoun;
  // `itemCount` counts things that wait for the person, like unread chats. The header then
  // points at other workspaces that have some, also when this one has some too.
  alertElsewhere?: boolean;
};

export type HeaderIntro = {
  firstOpen: boolean;
  home?: string;
  shot: LandingShot;
  onDone: () => Promise<unknown>;
};

// The top bar of every Soroi app: app switcher, app name, workspace, pages, then the person.
// `nav` holds NavLinks for wide screens, `mobileNav` holds NavTabs for a second row on small ones.
// `userMenuItems` adds the app's own entries to the avatar menu. "Ask a question" (Soroi Support,
// see support-chat.ts) and "Send feedback" (bug reports and ideas, see telemetry.ts) follow them.
// An app that can send only bug reports says "Report a bug".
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
  intro,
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
    pinnedApps: SuiteAppId[];
  } | null;
  onSignOut?: () => Promise<unknown>;
  userMenuItems?: UserMenuItem[];
  intro?: HeaderIntro;
  sticky?: boolean;
  className?: string;
}) {
  const [reporting, setReporting] = useState(false);
  const kinds = feedbackKinds(app, domain);
  const menuItems: UserMenuItem[] = [
    ...(userMenuItems ?? []),
    ...(canAskQuestions(domain)
      ? [
          {
            label: "Ask a question",
            icon: LifeBuoy,
            onSelect: () => openSupportChat(app, domain, user ?? undefined),
          },
        ]
      : []),
    ...(kinds.length > 0
      ? [
          {
            label: kinds.length > 1 ? "Send feedback" : "Report a bug",
            icon: kinds.length > 1 ? MessageSquarePlus : Bug,
            onSelect: () => setReporting(true),
          },
        ]
      : []),
  ];
  return (
    <>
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
                itemNoun={workspaces.itemNoun}
                alertElsewhere={workspaces.alertElsewhere}
              />
            </>
          ) : null}
          {nav ? (
            <nav className="ml-2 hidden items-center gap-1 md:flex">{nav}</nav>
          ) : null}
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {actions}
            <AppsMenu
              current={app}
              domain={domain}
              pinnedApps={user?.pinnedApps}
            />
            {user && onSignOut ? (
              <UserMenu
                user={user}
                domain={domain}
                onSignOut={onSignOut}
                items={menuItems}
              />
            ) : null}
          </div>
        </div>
        {mobileNav ? (
          <nav className="border-line flex [scrollbar-width:none] overflow-x-auto border-t px-1 md:hidden">
            {mobileNav}
          </nav>
        ) : null}
        {reporting ? (
          <ReportBugDialog
            app={app}
            domain={domain}
            email={user?.email}
            onClose={() => setReporting(false)}
          />
        ) : null}
      </header>
      {intro && app !== "account" && app !== "git" ? (
        <AppIntro
          app={app}
          description={landingContent[app].description}
          features={landingContent[app].features.slice(0, 4)}
          {...intro}
        />
      ) : null}
    </>
  );
}
