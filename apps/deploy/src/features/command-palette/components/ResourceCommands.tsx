import type { PaletteCommand } from "~/features/command-palette/commands";
import { useQuery } from "@tanstack/react-query";
import { Command } from "cmdk";
import {
  AppWindow,
  HardDrive,
  Network,
  RefreshCw,
  Rocket,
  ScrollText,
  Server,
  ShieldCheck,
} from "lucide-react";
import { CommandPaletteItem } from "~/features/command-palette/components/CommandPaletteItem";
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
  const trpc = useTRPC();
  // client-query: the palette opens anywhere, and these lists are not page data. Its triggers
  // prefetch them (prefetchPaletteLists); a closed palette costs nothing.
  const apps = useQuery(trpc.apps.list.queryOptions()).data ?? [];
  const servers = useQuery(trpc.servers.list.queryOptions()).data ?? [];
  const networks = useQuery(trpc.networks.list.queryOptions()).data ?? [];
  const firewalls = useQuery(trpc.firewalls.list.queryOptions()).data ?? [];
  const volumes = useQuery(trpc.volumes.list.queryOptions()).data ?? [];

  const resources: PaletteCommand[] = [
    ...networks.map((network) => ({
      id: `network:${network.id}`,
      label: `Open network ${network.name}`,
      group: "Resources" as const,
      icon: Network,
      to: `/networks/${network.id}`,
      keywords: ["network", "private", network.name, network.ipRange],
    })),
    ...firewalls.map((firewall) => ({
      id: `firewall:${firewall.id}`,
      label: `Open firewall ${firewall.name}`,
      group: "Resources" as const,
      icon: ShieldCheck,
      to: `/firewalls/${firewall.id}`,
      keywords: ["firewall", "rules", firewall.name],
    })),
    ...volumes.map((volume) => ({
      id: `volume:${volume.id}`,
      label: `Open volume ${volume.name}`,
      group: "Resources" as const,
      icon: HardDrive,
      to: `/volumes/${volume.id}`,
      keywords: ["volume", "disk", "storage", volume.name],
    })),
  ];

  return (
    <>
      {apps.length > 0 ? (
        <Command.Group heading="Apps" className={groupClassName}>
          {apps.flatMap((app) => {
            const open: PaletteCommand = {
              id: `app:${app.id}`,
              label: `Open ${app.name}`,
              group: "Apps",
              icon: AppWindow,
              to: `/apps/${app.id}`,
              keywords: ["app", app.name, app.repo ?? ""],
            };
            const deploy: PaletteCommand = {
              id: `app-deploy:${app.id}`,
              label: `Deploy ${app.name}`,
              group: "Apps",
              icon: Rocket,
              to: `/apps/${app.id}`,
              detail: "deploy",
              keywords: ["deploy", "ship", "release", app.name],
            };
            const last = app.lastDeployment;
            const logs: PaletteCommand = {
              id: `app-logs:${app.id}`,
              label: `Logs for ${app.name}`,
              group: "Apps",
              icon: ScrollText,
              to: `/apps/${app.id}`,
              detail: "last deploy",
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
        <Command.Group heading="Servers" className={groupClassName}>
          {servers.flatMap((server) => {
            const open: PaletteCommand = {
              id: `server:${server.id}`,
              label: `Open ${server.name}`,
              group: "Servers",
              icon: Server,
              to: `/servers/${server.id}`,
              keywords: ["server", server.name, server.ipv4 ?? ""],
            };
            const reboot: PaletteCommand = {
              id: `server-reboot:${server.id}`,
              label: `Reboot ${server.name}`,
              group: "Servers",
              icon: RefreshCw,
              to: `/servers/${server.id}`,
              detail: "reboot",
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
        <Command.Group heading="Resources" className={groupClassName}>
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
