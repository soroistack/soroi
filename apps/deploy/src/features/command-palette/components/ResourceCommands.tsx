import type { PaletteCommand } from "~/features/command-palette/commands";
import { useQuery } from "@tanstack/react-query";
import { Command } from "cmdk";
import {
  AppWindow,
  RefreshCw,
  Rocket,
  ScrollText,
  Server,
  ShieldCheck,
} from "lucide-react";
import { CommandPaletteItem } from "~/features/command-palette/components/CommandPaletteItem";
import { useT } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";

interface ResourceCommandsProps {
  groupClassName: string;
  onOpen: (command: PaletteCommand) => void;
  onReboot: (server: { id: string; name: string }) => void;
  onDeploy: (app: { id: string; name: string }) => void;
  onLogs: (app: { id: string }, deploymentId: string) => void;
}

// Per-resource commands for the open palette.
export function ResourceCommands({
  groupClassName,
  onOpen,
  onReboot,
  onDeploy,
  onLogs,
}: ResourceCommandsProps) {
  const t = useT();
  const trpc = useTRPC();
  // client-query: the palette opens anywhere, and these lists are not page data. Its triggers
  // prefetch them (prefetchPaletteLists); a closed palette costs nothing.
  const apps = useQuery(trpc.apps.list.queryOptions()).data ?? [];
  const servers = useQuery(trpc.servers.list.queryOptions()).data ?? [];
  const firewalls = useQuery(trpc.firewalls.list.queryOptions()).data ?? [];

  const resources: PaletteCommand[] = [
    ...firewalls.map((firewall) => ({
      id: `firewall:${firewall.id}`,
      label: t("commandPalette.openFirewall", { name: firewall.name }),
      group: "Resources" as const,
      icon: ShieldCheck,
      to: `/firewalls/${firewall.id}`,
      keywords: ["firewall", "rules", firewall.name],
    })),
  ];

  return (
    <>
      {apps.length > 0 ? (
        <Command.Group
          heading={t("commandPalette.resourceCommands.apps")}
          className={groupClassName}
        >
          {apps.flatMap((app) => {
            const open: PaletteCommand = {
              id: `app:${app.id}`,
              label: t("commandPalette.openResource", { name: app.name }),
              group: "Apps",
              icon: AppWindow,
              to: `/apps/${app.id}`,
              keywords: ["app", app.name, app.repo ?? ""],
            };
            const deploy: PaletteCommand = {
              id: `app-deploy:${app.id}`,
              label: t("commandPalette.deployApp", { name: app.name }),
              group: "Apps",
              icon: Rocket,
              to: `/apps/${app.id}`,
              detail: t("commandPalette.detailDeploy"),
              keywords: ["deploy", "ship", "release", app.name],
            };
            const last = app.lastDeployment;
            const logs: PaletteCommand = {
              id: `app-logs:${app.id}`,
              label: t("commandPalette.appLogs", { name: app.name }),
              group: "Apps",
              icon: ScrollText,
              to: `/apps/${app.id}`,
              detail: t("commandPalette.detailLastDeploy"),
              keywords: ["logs", "build", "output", app.name],
            };
            return [
              <CommandPaletteItem
                key={open.id}
                value={open.id}
                command={open}
                onSelect={() => onOpen(open)}
              />,
              ...(app.sourceMode === "git"
                ? [
                    <CommandPaletteItem
                      key={deploy.id}
                      value={deploy.id}
                      command={deploy}
                      onSelect={() => onDeploy(app)}
                    />,
                  ]
                : []),
              ...(last
                ? [
                    <CommandPaletteItem
                      key={logs.id}
                      value={logs.id}
                      command={logs}
                      onSelect={() => onLogs(app, last.id)}
                    />,
                  ]
                : []),
            ];
          })}
        </Command.Group>
      ) : null}
      {servers.length > 0 ? (
        <Command.Group
          heading={t("commandPalette.resourceCommands.servers")}
          className={groupClassName}
        >
          {servers.flatMap((server) => {
            const open: PaletteCommand = {
              id: `server:${server.id}`,
              label: t("commandPalette.openResource", { name: server.name }),
              group: "Servers",
              icon: Server,
              to: `/servers/${server.id}`,
              keywords: ["server", server.name, server.ipv4 ?? ""],
            };
            const reboot: PaletteCommand = {
              id: `server-reboot:${server.id}`,
              label: t("commandPalette.rebootServer", { name: server.name }),
              group: "Servers",
              icon: RefreshCw,
              to: `/servers/${server.id}`,
              detail: t("commandPalette.detailReboot"),
              keywords: ["reboot", "restart", "power", server.name],
            };
            return [
              <CommandPaletteItem
                key={open.id}
                value={open.id}
                command={open}
                onSelect={() => onOpen(open)}
              />,
              ...(server.status === "running"
                ? [
                    <CommandPaletteItem
                      key={reboot.id}
                      value={reboot.id}
                      command={reboot}
                      onSelect={() => onReboot(server)}
                    />,
                  ]
                : []),
            ];
          })}
        </Command.Group>
      ) : null}
      {resources.length > 0 ? (
        <Command.Group
          heading={t("commandPalette.resourceCommands.resources")}
          className={groupClassName}
        >
          {resources.map((command) => (
            <CommandPaletteItem
              key={command.id}
              value={command.id}
              command={command}
              onSelect={() => onOpen(command)}
            />
          ))}
        </Command.Group>
      ) : null}
    </>
  );
}
