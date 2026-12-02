import { z } from "zod/v4";
import { EGRESS_GUARD_NOTE } from "~/features/firewalls/firewalls";
import {
  getFirewallDetail,
  listFirewalls,
} from "~/features/firewalls/server/service";
import { defineMcpTool } from "~/features/mcp/server/define-mcp-tool";

export const listFirewallsTool = defineMcpTool({
  name: "list_firewalls",
  title: "List firewalls",
  description: `Lists the workspace firewalls with their rules and the servers they protect. ${EGRESS_GUARD_NOTE} on every server by a firewall Soroi Deploy manages, which is not listed.`,
  access: "read",
  input: z.object({}),
  run: async ({ db, workspace }) => {
    const firewalls = await listFirewalls(db, workspace.id);
    return {
      text: `${firewalls.length} ${firewalls.length === 1 ? "firewall" : "firewalls"}.`,
      data: { firewalls, note: EGRESS_GUARD_NOTE },
    };
  },
});

export const getFirewallTool = defineMcpTool({
  name: "get_firewall",
  title: "Get firewall",
  description:
    "Shows one firewall: its rules (ips are sources of inbound rules and destinations of outbound rules), the servers it protects and the servers it could be applied to.",
  access: "read",
  input: z.object({
    firewallId: z.uuid().describe("The Soroi Deploy ID of the firewall."),
  }),
  run: async ({ db, workspace }, input) => {
    const firewall = await getFirewallDetail(
      db,
      workspace.id,
      input.firewallId,
    );
    if (!firewall)
      return { isError: true, text: "Firewall not found in this workspace." };
    return {
      text: `Firewall "${firewall.name}" with ${firewall.rules.length} rules.`,
      data: { ...firewall, note: EGRESS_GUARD_NOTE },
    };
  },
});

export const firewallTools = [listFirewallsTool, getFirewallTool];
