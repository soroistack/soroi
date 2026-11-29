import { AppHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { openWorkspace } from "~/features/accounts/session-guards";
import { CommandButton } from "~/features/shell/components/CommandButton";
import { UserMenu } from "~/features/shell/components/UserMenu";
import { UtcClock } from "~/features/shell/components/UtcClock";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { useTRPC } from "~/platform/trpc-client";

// Deploy keeps its own user menu: it also holds Audit log, Agents and Settings.
export function TopBar() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.workspaces.me.queryOptions());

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
      }}
      actions={
        <>
          <UtcClock />
          <CommandButton />
        </>
      }
      userMenu={<UserMenu />}
    />
  );
}
