import { z } from "zod/v4";
import { defineMcpTool } from "~/features/mcp/server/define-mcp-tool";
import { listPlacementGroups } from "~/features/placement-groups/server/service";

export const listPlacementGroupsTool = defineMcpTool({
  name: "list_placement_groups",
  title: "List placement groups",
  description:
    "Lists the workspace's spread placement groups and the servers in each. Servers in one group run on different physical hosts.",
  access: "read",
  input: z.object({}),
  run: async ({ db, workspace }) => {
    const groups = await listPlacementGroups(db, workspace.id);
    return {
      text: `${groups.length} placement ${groups.length === 1 ? "group" : "groups"}.`,
      data: groups.map((group) => ({
        id: group.id,
        name: group.name,
        type: group.type,
        servers: group.members,
        serverCount: group.serverCount,
      })),
    };
  },
});

export const placementGroupTools = [listPlacementGroupsTool];
