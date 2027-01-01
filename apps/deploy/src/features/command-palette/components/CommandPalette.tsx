import type { LinkProps } from "@tanstack/react-router";
import type { PaletteCommand } from "~/features/command-palette/commands";
import { useEffect, useMemo, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Command } from "cmdk";
import { Clock, Search } from "lucide-react";
import {
  setCommandPaletteOpen,
  toggleCommandPalette,
  useCommandPaletteOpen,
} from "~/features/command-palette/command-palette-store";
import { PALETTE_COMMANDS } from "~/features/command-palette/commands";
import { CommandPaletteItem } from "~/features/command-palette/components/CommandPaletteItem";
import { ResourceCommands } from "~/features/command-palette/components/ResourceCommands";
import { SuiteAppCommands } from "~/features/command-palette/components/SuiteAppCommands";
import { prefetchPaletteLists } from "~/features/command-palette/palette-prefetch";
import {
  readRecentCommandIds,
  rememberCommand,
} from "~/features/command-palette/recent-commands";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { canManageWorkspace } from "~/features/workspaces/workspaces";
import { useTRPC } from "~/platform/trpc-client";
import { Kbd } from "~/ui/Kbd";

const groupClasses =
  "[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-fg-subtle";

export function CommandPalette() {
  const open = useCommandPaletteOpen();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  // client-query: the palette is on every page, also signed out. App pages have this in the cache.
  const { data: me } = useQuery({
    ...trpc.workspaces.me.queryOptions(),
    enabled: open,
  });
  const canManage = !me || canManageWorkspace(me.current.role);
  // Lives outside the palette dialog, so the confirm dialog and progress outlast it.
  const power = usePlannedChange(trpc.servers, {
    onExecuted: async ({ plan }) => {
      await queryClient.invalidateQueries({
        queryKey: trpc.servers.pathKey(),
      });
      if (!plan.subject.id) return;
      await navigate({
        to: "/servers/$serverId",
        params: { serverId: plan.subject.id },
        search: { plan: plan.id },
      });
    },
  });

  const deploy = usePlannedChange(trpc.apps, {
    onExecuted: async ({ plan, result }) => {
      await queryClient.invalidateQueries({ queryKey: trpc.apps.pathKey() });
      if (!plan.subject.id) return;
      const deploymentId =
        typeof result === "object" && result !== null
          ? (result as Record<string, unknown>).deploymentId
          : undefined;
      await navigate({
        to: "/apps/$appId",
        params: { appId: plan.subject.id },
        search:
          typeof deploymentId === "string" ? { deployment: deploymentId } : {},
      });
    },
  });

  // effect: ⌘K works on every page, so it listens on window. No React event covers that.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        prefetchPaletteLists(queryClient, trpc);
        toggleCommandPalette();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [queryClient, trpc]);

  const recent = useMemo(
    () =>
      open
        ? readRecentCommandIds()
            .map((id) => PALETTE_COMMANDS.find((command) => command.id === id))
            .filter((command) => command !== undefined)
        : [],
    [open],
  );

  function reboot(server: { id: string }) {
    setCommandPaletteOpen(false);
    setSearch("");
    void power.start({
      operation: "server.power",
      input: { id: server.id, command: "reboot" },
    });
  }

  function deployApp(app: { id: string }) {
    setCommandPaletteOpen(false);
    setSearch("");
    void deploy.start({ operation: "app.deploy", input: { appId: app.id } });
  }

  function openLogs(app: { id: string }, deploymentId: string) {
    setCommandPaletteOpen(false);
    setSearch("");
    void navigate({
      to: "/apps/$appId",
      params: { appId: app.id },
      search: { deployment: deploymentId },
    });
  }

  function openResource(command: PaletteCommand) {
    setCommandPaletteOpen(false);
    setSearch("");
    void navigate({ to: command.to as LinkProps["to"] });
  }

  function run(command: PaletteCommand) {
    rememberCommand(command.id);
    setCommandPaletteOpen(false);
    void navigate({ to: command.to as LinkProps["to"] });
  }

  return (
    <>
      <Dialog.Root
        open={open}
        onOpenChange={(next) => {
          setCommandPaletteOpen(next);
          if (!next) setSearch("");
        }}
      >
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-[oklch(0.08_0.03_262/0.55)] backdrop-blur-[3px] transition-opacity duration-200 data-ending-style:opacity-0 data-ending-style:duration-100 data-starting-style:opacity-0" />
          <Dialog.Popup
            aria-label="Command palette"
            className="rounded-panel border-line-strong bg-surface-solid fixed top-[max(1rem,14vh)] left-1/2 z-50 w-[calc(100vw-1.5rem)] max-w-xl origin-top -translate-x-1/2 overflow-hidden border shadow-[0_32px_96px_-16px_oklch(0.04_0.03_262/0.85),0_0_0_1px_oklch(1_0_0/0.02),inset_0_1px_0_oklch(1_0_0/0.05)] transition-[scale,opacity,translate] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] outline-none data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-ending-style:duration-100 data-starting-style:-translate-y-2 data-starting-style:scale-[0.98] data-starting-style:opacity-0"
          >
            <Dialog.Title className="sr-only">Command palette</Dialog.Title>
            <Command label="Command palette" loop className="flex flex-col">
              <div className="border-line flex items-center gap-3 border-b px-4">
                <Search className="text-ion size-4 shrink-0" />
                <Command.Input
                  value={search}
                  onValueChange={setSearch}
                  placeholder="Search pages and actions…"
                  className="text-fg placeholder:text-fg-subtle h-14 w-full bg-transparent text-[0.9375rem] outline-none focus-visible:shadow-none focus-visible:outline-none"
                />
                <Kbd>esc</Kbd>
              </div>
              <Command.List className="max-h-[min(60vh,420px)] scroll-py-2 overflow-y-auto px-2 pb-2">
                <Command.Empty className="text-fg-muted px-3 py-10 text-center text-sm">
                  No page or action matches.
                </Command.Empty>
                {recent.length > 0 && search === "" ? (
                  <Command.Group heading="Recent" className={groupClasses}>
                    {recent.map((command) => (
                      <CommandPaletteItem
                        key={command.id}
                        value={`recent:${command.id}`}
                        command={command}
                        iconOverride={Clock}
                        onSelect={() => run(command)}
                      />
                    ))}
                  </Command.Group>
                ) : null}
                {(["Actions", "Go to"] as const).map((group) => (
                  <Command.Group
                    key={group}
                    heading={group}
                    className={groupClasses}
                  >
                    {PALETTE_COMMANDS.filter(
                      (c) =>
                        c.group === group && (canManage || !c.managersOnly),
                    ).map((command) => (
                      <CommandPaletteItem
                        key={command.id}
                        value={command.id}
                        command={command}
                        onSelect={() => run(command)}
                      />
                    ))}
                  </Command.Group>
                ))}
                {open ? (
                  <ResourceCommands
                    groupClassName={groupClasses}
                    onOpen={openResource}
                    onReboot={canManage ? reboot : null}
                    onDeploy={deployApp}
                    onLogs={openLogs}
                  />
                ) : null}
                <SuiteAppCommands groupClassName={groupClasses} />
              </Command.List>
              <div className="border-line text-fg-subtle flex items-center gap-4 border-t px-4 py-2.5 text-xs">
                <span className="flex items-center gap-1.5">
                  <Kbd>↑</Kbd>
                  <Kbd>↓</Kbd> move
                </span>
                <span className="flex items-center gap-1.5">
                  <Kbd>↵</Kbd> open
                </span>
                <span className="ml-auto hidden items-center gap-1.5 sm:flex">
                  <Kbd>⌘</Kbd>
                  <Kbd>K</Kbd> toggle
                </span>
              </div>
            </Command>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
      <PlanConfirmDialog change={power} confirmLabel="Reboot server" />
      <PlanConfirmDialog change={deploy} confirmLabel="Deploy" />
    </>
  );
}
