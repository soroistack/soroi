import type { SuiteWorkspace } from "@soroi/suite";
import type { Viewer } from "~/features/accounts/accounts";
import { AppHeader, cn } from "@soroi/ui";
import { accountUrl } from "~/features/accounts/account-links";
import {
  finishIntro,
  logOut,
  openWorkspace,
} from "~/features/accounts/auth-actions";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { buttonClasses } from "~/ui/button-classes";
import { Icon } from "~/ui/Icon";
import { Link } from "~/ui/Link";

export function TopBar({
  viewer,
  workspaces,
}: {
  viewer: Viewer | null;
  workspaces: SuiteWorkspace[];
}) {
  return (
    <AppHeader
      app="analytics"
      domain={SOROI_DOMAIN}
      sticky
      workspaces={
        viewer
          ? {
              workspaces,
              currentId: viewer.workspaceId,
              onSwitch: openWorkspace,
              reloadTo: "/",
              itemNoun: { one: "app", other: "apps" },
            }
          : null
      }
      actions={
        viewer ? (
          <>
            <Link
              href={accountUrl("/agents")}
              className={cn(buttonClasses("ghost", "sm"), "max-sm:hidden")}
            >
              AI agents
            </Link>
            <Link
              href="/sites/new"
              className={buttonClasses("secondary", "sm")}
            >
              <Icon name="plus" className="size-3.5" />
              <span className="max-sm:sr-only">Add app</span>
            </Link>
          </>
        ) : (
          <Link
            href={accountUrl("/login")}
            className={buttonClasses("ghost", "sm")}
          >
            Log in
          </Link>
        )
      }
      user={
        viewer
          ? {
              email: viewer.email,
              name: null,
              color: viewer.color,
              pinnedApps: viewer.pinnedApps ?? [],
            }
          : null
      }
      onSignOut={logOut}
      intro={{
        firstOpen: viewer?.firstOpen ?? false,
        shot: landingShots.main,
        onDone: finishIntro,
      }}
    />
  );
}
