import type { CloudResourceRow } from "~/features/cloud-resources/server/service";
import type { PricingCache } from "~/features/snapshots/server/snapshot-billing";
import type { DbOrTx } from "~/platform/db";
import { listResources } from "~/features/cloud-resources/server/service";
import { billing } from "~/features/snapshots/server/snapshot-billing";

type ServerRow = CloudResourceRow<"server">;

async function monthlyCentsOf(sizeGb: number | null, pricing?: PricingCache) {
  if (sizeGb === null) return null;
  try {
    return (await (await billing()).quoteSnapshot({ sizeGb }, pricing))
      .monthlyCents;
  } catch (error) {
    console.error("Snapshot price is unavailable", error);
    return null;
  }
}

function serverRef(
  servers: ServerRow[],
  projectId: string,
  hetznerId: number | null,
) {
  if (hetznerId === null) return null;
  const server = servers.find(
    (entry) =>
      entry.hetznerProjectId === projectId &&
      entry.hetznerId === String(hetznerId),
  );
  return server ? { id: server.id, name: server.name } : null;
}

// Snapshots and the automatic backups of the workspace's servers, newest first.
export async function listSnapshots(
  db: DbOrTx,
  workspaceId: string,
  pricing?: PricingCache,
) {
  const [images, servers] = await Promise.all([
    listResources(db, workspaceId, "image"),
    listResources(db, workspaceId, "server"),
  ]);
  const views = await Promise.all(
    images.map(async (image) => ({
      id: image.id,
      type: image.data.type,
      description: image.name,
      status: image.data.status,
      // Compressed size. Null until Hetzner finishes the image.
      imageSizeGb: image.data.imageSizeGb,
      diskSizeGb: image.data.diskSizeGb,
      architecture: image.data.architecture,
      osFlavor: image.data.osFlavor,
      // Backups only. Snapshots outlive their server.
      server: serverRef(
        servers,
        image.hetznerProjectId,
        image.data.boundToServerId,
      ),
      monthlyCents:
        image.data.type === "snapshot"
          ? await monthlyCentsOf(image.data.imageSizeGb, pricing)
          : null,
      createdAt: image.data.createdAt,
    })),
  );
  views.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return {
    snapshots: views.filter((view) => view.type === "snapshot"),
    backups: views.filter((view) => view.type === "backup"),
  };
}

// Servers a snapshot can be taken from or restored to.
export async function listSnapshotServers(db: DbOrTx, workspaceId: string) {
  const servers = await listResources(db, workspaceId, "server");
  return servers.map((server) => ({
    id: server.id,
    name: server.name,
    location: server.data.location,
    status: server.data.status,
    diskGb: server.data.primaryDiskGb,
    architecture: server.data.serverType.architecture,
  }));
}
