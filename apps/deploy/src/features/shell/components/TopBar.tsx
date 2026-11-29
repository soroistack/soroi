import { WorkspaceSwitcher } from "@soroi/suite";
import { useSuspenseQuery } from "@tanstack/react-query";
import { openWorkspace } from "~/features/accounts/session-guards";
import { CommandButton } from "~/features/shell/components/CommandButton";
import { UserMenu } from "~/features/shell/components/UserMenu";
import { UtcClock } from "~/features/shell/components/UtcClock";
import { Wordmark } from "~/features/shell/components/Wordmark";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { useTRPC } from "~/platform/trpc-client";

export function TopBar() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.workspaces.me.queryOptions());

  return (
    <header className="border-line bg-canvas/70 sticky top-0 z-40 flex h-14 shrink-0 items-center gap-3 border-b px-4 backdrop-blur-xl sm:px-6 lg:px-8">
      <div className="lg:hidden">
        <Wordmark />
      </div>
      <div className="[&_[role=menu]]:bg-surface-solid hidden sm:block">
        <WorkspaceSwitcher
          workspaces={data.soroiWorkspaces}
          currentId={data.current.id}
          domain={SOROI_DOMAIN}
          onSwitch={openWorkspace}
          reloadTo="/"
        />
      </div>
      <div className="ml-auto flex items-center gap-3">
        <UtcClock />
        <CommandButton />
        <UserMenu />
      </div>
    </header>
  );
}
