import type { CloudResourceRow } from "~/features/cloud-resources/server/service";
import type { DbOrTx } from "~/platform/db";
import { listResources } from "~/features/cloud-resources/server/service";

// The workspace's servers in a group. Hetzner IDs the workspace does not own are counted, not named.
export function groupMembers(
  group: CloudResourceRow<"placement_group">,
  servers: CloudResourceRow<"server">[],
) {
  const members = group.data.serverIds.flatMap((hetznerId) => {
    const server = servers.find(
      (entry) =>
        entry.hetznerProjectId === group.hetznerProjectId &&
        entry.hetznerId === String(hetznerId),
    );
    return server
      ? [
          {
            id: server.id,
            name: server.name,
            location: server.data.location,
            status: server.data.status,
          },
        ]
      : [];
  });
  return { members, serverCount: group.data.serverIds.length };
}

export async function listPlacementGroups(db: DbOrTx, workspaceId: string) {
  const [groups, servers] = await Promise.all([
    listResources(db, workspaceId, "placement_group"),
    listResources(db, workspaceId, "server"),
  ]);
  return groups.map((group) => ({
    id: group.id,
    name: group.name,
    type: group.data.type,
    ...groupMembers(group, servers),
    createdAt: group.createdAt,
  }));
}
