import { z } from "zod/v4";
import { defineMcpTool } from "~/features/mcp/server/define-mcp-tool";
import {
  getNetworkDetail,
  listNetworks,
} from "~/features/networks/server/service";

export const listNetworksTool = defineMcpTool({
  name: "list_networks",
  title: "List networks",
  description:
    "Lists the private networks of the workspace with their IP range, subnets per network zone and attached servers with private IPs.",
  access: "read",
  input: z.object({}),
  run: async ({ db, workspace }) => {
    const networks = await listNetworks(db, workspace.id);
    return {
      text: `${networks.length} ${networks.length === 1 ? "network" : "networks"}.`,
      data: networks,
    };
  },
});

export const getNetworkTool = defineMcpTool({
  name: "get_network",
  title: "Get network",
  description:
    "Shows one private network: subnets, attached servers with private IPs, and servers that could join it (canAttach is true when the network has a subnet in the server's network zone).",
  access: "read",
  input: z.object({
    networkId: z.uuid().describe("The Soroi Deploy ID of the network."),
  }),
  run: async ({ db, workspace }, input) => {
    const network = await getNetworkDetail(db, workspace.id, input.networkId);
    if (!network)
      return { isError: true, text: "Network not found in this workspace." };
    return {
      text: `Network "${network.name}" (${network.ipRange}).`,
      data: network,
    };
  },
});

export const networkTools = [listNetworksTool, getNetworkTool];
