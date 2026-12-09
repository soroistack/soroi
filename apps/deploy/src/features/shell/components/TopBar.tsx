import type { UserMenuItem } from "@soroi/ui";
import { AppHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useMatch, useNavigate } from "@tanstack/react-router";
import { openWorkspace, signOut } from "~/features/accounts/session-guards";
import { LanguageSwitcher } from "~/features/i18n/components/LanguageSwitcher";
import { useT } from "~/features/i18n/use-t";
import { CommandButton } from "~/features/shell/components/CommandButton";
import { UtcClock } from "~/features/shell/components/UtcClock";
import { navItemsIn } from "~/features/shell/nav-items";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { useTRPC } from "~/platform/trpc-client";

// Audit log, Agents and Settings live in the avatar menu instead of the sidebar.
const ACCOUNT_ITEMS = navItemsIn("account");

export function TopBar() {
  const t = useT();
  const trpc = useTRPC();
  const navigate = useNavigate();
  const { data } = useSuspenseQuery(trpc.workspaces.me.queryOptions());
  const user = useMatch({
    from: "/_app",
    shouldThrow: false,
    select: (match) => match.context.user,
  });
  const items: UserMenuItem[] = ACCOUNT_ITEMS.map((item) => ({
    label: t(item.label),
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
        itemNoun: {
          one: "app",
          other: "apps",
          label: (count) => t("shell.workspaceItems.appCount", { count }),
        },
      }}
      actions={
        <>
          <UtcClock />
          <LanguageSwitcher />
          <CommandButton />
        </>
      }
      user={
        user ? { email: user.email, name: user.name, color: user.color } : null
      }
      onSignOut={signOut}
      userMenuItems={items}
    />
  );
}
