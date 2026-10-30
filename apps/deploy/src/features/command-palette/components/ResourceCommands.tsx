import type { PaletteCommand } from "~/features/command-palette/commands";
import { useQuery } from "@tanstack/react-query";
import { Command } from "cmdk";
import {
  HardDrive,
  Network,
  RefreshCw,
  Server,
  ShieldCheck,
} from "lucide-react";
import { CommandPaletteItem } from "~/features/command-palette/components/CommandPaletteItem";
import { useTRPC } from "~/platform/trpc-client";

interface ResourceCommandsProps {
  groupClassName: string;
  onOpen: (command: PaletteCommand) => void;
  onReboot: (server: { id: string; name: string }) => void;
}

// Per-resource commands. The lists load when the palette opens, so closed palettes cost nothing.
export function ResourceCommands({
  groupClassName,
  onOpen,
  onReboot,
}: ResourceCommandsProps) {
  const trpc = useTRPC();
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
