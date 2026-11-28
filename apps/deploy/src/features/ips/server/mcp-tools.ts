import { z } from "zod/v4";
import { listIps } from "~/features/ips/server/service";
import { defineMcpTool } from "~/features/mcp/server/define-mcp-tool";

export const listIpsTool = defineMcpTool({
  name: "list_ips",
  title: "List IPs",
  description:
    "Lists the primary and floating IPs of the workspace: address, type, location, assigned server, reverse DNS and monthly price in euro cents excluding VAT. Primary IPs that servers got at launch are included.",
  access: "read",
  input: z.object({}),
  run: async ({ db, workspace }) => {
    const ips = await listIps(db, workspace.id);
    return {
      text: `${ips.primary.length} primary and ${ips.floating.length} floating IPs.`,
      data: { primary: ips.primary, floating: ips.floating },
    };
  },
});

export const ipTools = [listIpsTool];
