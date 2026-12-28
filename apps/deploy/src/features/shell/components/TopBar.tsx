import type { UserMenuItem } from "@soroi/ui";
import { AppHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useMatch, useNavigate } from "@tanstack/react-router";
import {
  finishIntro,
  openWorkspace,
  signOut,
} from "~/features/accounts/session-guards";
import { landingShots } from "~/features/landing/landing-shots";
import { CommandButton } from "~/features/shell/components/CommandButton";
import { UtcClock } from "~/features/shell/components/UtcClock";
import { navItemsIn } from "~/features/shell/nav-items";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { useTRPC } from "~/platform/trpc-client";

// Audit log, Agents and Settings live in the avatar menu instead of the sidebar.
const ACCOUNT_ITEMS = navItemsIn("account");

export function TopBar() {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const { data } = useSuspenseQuery(trpc.workspaces.me.queryOptions());
  const user = useMatch({
    from: "/_app",
    shouldThrow: false,
    select: (match) => match.context.user,
  });
  const items: UserMenuItem[] = ACCOUNT_ITEMS.map((item) => ({
    label: item.label,
    icon: item.icon,
    onSelect: () => void navigate({ to: item.to }),
  }));

  return (
    <AppHeader
      app="deploy"
      domain={SOROI_DOMAIN}
      sticky
      className="[&_[role=menu]]:bg-surface-solid"
      workspaces={{
        workspaces: data.soroiWorkspaces,
        currentId: data.current.id,
        onSwitch: openWorkspace,
        reloadTo: "/",
        itemNoun: { one: "app", other: "apps" },
      }}
      actions={
        <>
          <UtcClock />
          <CommandButton />
        </>
      }
      user={
        user
          ? {
              email: user.email,
              name: user.name,
              color: user.color,
              pinnedApps: user.pinnedApps,
            }
          : null
      }
      onSignOut={signOut}
      intro={{
        firstOpen: user?.firstOpen ?? false,
        shot: landingShots.main,
        onDone: finishIntro,
      }}
      userMenuItems={items}
    />
  );
}
