import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { defineMcpTool } from "~/features/mcp/server/define-mcp-tool";
import {
  getCreateOptions,
  getServerDetail,
  getServerMetricsSummary,
  listServers,
} from "~/features/servers/server/service";
import { METRIC_WINDOW_KEYS } from "~/features/servers/servers";

const serverId = z
  .uuid()
  .describe("The Orbit ID of the server, from list_servers.");

const NOT_FOUND = () =>
  new TRPCError({ code: "NOT_FOUND", message: "Server not found." });

export const listServersTool = defineMcpTool({
  name: "list_servers",
  title: "List servers",
  description:
    "Lists the workspace's cloud servers with their Orbit ID, status, type, location, public IPs and monthly price in euro cents (excluding VAT).",
  access: "read",
  input: z.object({}),
  run: async ({ db, workspace }) => {
    const servers = await listServers(db, workspace.id);
    return {
      text: `${servers.length} ${servers.length === 1 ? "server" : "servers"}.`,
      data: servers.map((server) => ({
        id: server.id,
        name: server.name,
        status: server.status,
        serverType: server.serverType.name,
        location: server.location,
        ipv4: server.ipv4,
        ipv6: server.ipv6,
        backups: server.backups,
        monthlyCents: server.monthlyCents,
      })),
    };
  },
});

export const getServerTool = defineMcpTool({
  name: "get_server",
  title: "Get server",
  description:
    "Shows one server: specs, image, IPs with reverse DNS, private networks, firewalls, volumes, backups and its cost this month in euro cents.",
  access: "read",
  input: z.object({ id: serverId }),
  run: async ({ db, workspace }, input) => {
    const server = await getServerDetail(db, workspace.id, input.id);
    if (!server) throw NOT_FOUND();
    return {
      text: `Server "${server.name}" is ${server.status}.`,
      data: {
        id: server.id,
        name: server.name,
        status: server.status,
        location: server.location,
        serverType: server.serverType,
        image: server.image,
        diskGb: server.primaryDiskGb,
        addresses: server.addresses,
        privateNetworks: server.privateNetworks,
        firewalls: server.firewalls.map((firewall) => firewall.name),
        volumes: server.volumes,
        backupWindow: server.backupWindow,
        monthlyCents: server.monthlyCents,
        monthToDateCents: server.billing.monthToDateCents,
        createdAt: server.createdAt.toISOString(),
      },
    };
  },
});

export const getServerMetricsTool = defineMcpTool({
  name: "get_server_metrics",
  title: "Get server metrics",
  description:
    "Summarises a server's load over the last hour, day or week: average and peak CPU in percent of all cores, and bytes received and sent.",
  access: "read",
  input: z.object({
    id: serverId,
    window: z.enum(METRIC_WINDOW_KEYS).default("1h"),
  }),
  run: async ({ db, workspace }, input) => {
    const summary = await getServerMetricsSummary(db, workspace.id, input);
    if (!summary) throw NOT_FOUND();
    return {
      text: `Server "${summary.name}" averaged ${summary.cpuAveragePercent ?? "no"} % CPU over ${input.window}.`,
      data: summary,
    };
  },
});

export const listServerOptionsTool = defineMcpTool({
  name: "list_server_options",
  title: "List server options",
  description:
    "Lists what server_create accepts: server types with specs, the locations where each is available and its monthly price in euro cents, system images, the workspace's SSH keys and its server quota.",
  access: "read",
  input: z.object({}),
  run: async ({ db, workspace }) => {
    const options = await getCreateOptions(db, workspace);
    return {
      text: `${options.serverTypes.length} server types, ${options.images.length} operating systems, ${options.sshKeys.length} SSH keys.`,
      data: {
        serverTypes: options.serverTypes.map((type) => ({
          name: type.name,
          group: type.group,
          cores: type.cores,
          memoryGb: type.memoryGb,
          diskGb: type.diskGb,
          architecture: type.architecture,
          locked: type.locked,
          availableIn: type.availableIn,
          monthlyCents: Object.fromEntries(
            type.prices.map((price) => [price.location, price.monthlyCents]),
          ),
        })),
        images: options.images.map((group) => ({
          os: group.label,
          images: group.versions.map((version) => ({
            name: version.name,
            architectures: version.architectures,
          })),
        })),
        sshKeys: options.sshKeys.map((key) => ({ id: key.id, name: key.name })),
        backupPercent: options.backupPercent,
        quota: options.quota,
      },
    };
  },
});

export const serverTools = [
  listServersTool,
  getServerTool,
  getServerMetricsTool,
  listServerOptionsTool,
];
