import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { getDnsZone, listDnsZones } from "~/features/dns/server/service";
import { defineMcpTool } from "~/features/mcp/server/define-mcp-tool";

export const listDnsZonesTool = defineMcpTool({
  name: "list_dns_zones",
  title: "List DNS zones",
  description:
    'Lists the DNS zones of the workspace: domain, status, record counts and the nameservers the registrar must use. Status "pending_delegation" means the registrar does not point to those nameservers yet.',
  access: "read",
  input: z.object({}),
  run: async ({ db, workspace }) => {
    const zones = await listDnsZones(db, workspace.id);
    return { text: `${zones.length} DNS zones.`, data: zones };
  },
});

export const getDnsZoneTool = defineMcpTool({
  name: "get_dns_zone",
  title: "Get DNS zone",
  description:
    "Shows one DNS zone with all record sets (name, type, TTL, values), its delegation status and nameservers. Pass the zone ID from list_dns_zones.",
  access: "read",
  input: z.object({
    zoneId: z.uuid().describe("The Soroi Deploy ID of the zone."),
  }),
  run: async ({ db, workspace }, input) => {
    const zone = await getDnsZone(db, workspace.id, input.zoneId);
    if (!zone)
      throw new TRPCError({ code: "NOT_FOUND", message: "Zone not found." });
    const { servers: _servers, ...data } = zone;
    return {
      text: `${zone.name}: ${zone.recordSets.length} record sets, ${zone.status}.`,
      data,
    };
  },
});

export const dnsTools = [listDnsZonesTool, getDnsZoneTool];
