import { useSuspenseQuery } from "@tanstack/react-query";
import { ChevronsUpDown } from "lucide-react";
import { AssistantButton } from "~/features/assistant/components/AssistantButton";
import { CommandButton } from "~/features/shell/components/CommandButton";
import { UserMenu } from "~/features/shell/components/UserMenu";
import { UtcClock } from "~/features/shell/components/UtcClock";
import { Wordmark } from "~/features/shell/components/Wordmark";
import { useTRPC } from "~/platform/trpc-client";

export function TopBar() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.workspaces.me.queryOptions());
  const workspaceName = data.current.name;

  return (
    <header className="border-line bg-canvas/70 sticky top-0 z-40 flex h-14 shrink-0 items-center gap-3 border-b px-4 backdrop-blur-xl sm:px-6 lg:px-8">
      <div className="lg:hidden">
        <Wordmark />
      </div>
      <button
        type="button"
        className="rounded-control text-fg hover:bg-raised/60 hidden h-9 cursor-pointer items-center gap-2 px-2.5 text-sm transition-colors sm:flex"
      >
        <span
          aria-hidden
          className="bg-flare/15 text-flare grid size-5 place-items-center rounded-[5px] font-mono text-[0.625rem]"
        >
          {workspaceName.charAt(0).toUpperCase()}
        </span>
        <span className="max-w-48 truncate">{workspaceName}</span>
        <ChevronsUpDown className="text-fg-subtle size-3.5" />
      </button>
      <div className="ml-auto flex items-center gap-3">
        <UtcClock />
        <CommandButton />
        <AssistantButton />
        <UserMenu />
      </div>
    </header>
  );
}
