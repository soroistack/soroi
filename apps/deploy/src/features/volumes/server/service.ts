import type { quoteVolume } from "~/features/billing/server/service";
import type { CloudResourceRow } from "~/features/cloud-resources/server/service";
import type { DbOrTx } from "~/platform/db";
import {
  getResource,
  listResources,
  withoutManaged,
} from "~/features/cloud-resources/server/service";
import { mountCommands } from "~/features/volumes/volumes";

type PricingCache = Parameters<typeof quoteVolume>[1];

// Billing reads the server env, so it loads on use. MCP tool tests import this file.
const billing = () => import("~/features/billing/server/service");

// Monthly selling price, or null when the price list cannot be loaded. A list must not fail on prices.
async function monthlyCentsOf(
  volume: { sizeGb: number; location: string },
  pricing?: PricingCache,
) {
  try {
    return (await (await billing()).quoteVolume(volume, pricing)).monthlyCents;
  } catch (error) {
    console.error("Volume price is unavailable", error);
    return null;
  }
}

function toVolumeView(
  volume: CloudResourceRow<"volume">,
  servers: CloudResourceRow<"server">[],
  monthlyCents: number | null,
) {
  const assignee = volume.data.assignee;
  const server =
    assignee?.type === "server"
      ? servers.find(
          (entry) =>
            entry.hetznerProjectId === volume.hetznerProjectId &&
            entry.hetznerId === String(assignee.id),
        )
      : undefined;
  return {
    id: volume.id,
    name: volume.name,
    sizeGb: volume.data.sizeGb,
    location: volume.data.location,
    status: volume.data.status,
    format: volume.data.format,
    linuxDevice: volume.data.linuxDevice,
    server: server ? { id: server.id, name: server.name } : null,
    // True when Hetzner reports an attachment to a server this workspace does not see.
    attachedElsewhere: assignee !== null && !server,
    monthlyCents,
    createdAt: volume.createdAt,
    syncedAt: volume.syncedAt,
  };
}

export async function listVolumes(
  db: DbOrTx,
  workspaceId: string,
  pricing?: PricingCache,
) {
  const [volumes, servers] = await Promise.all([
    listResources(db, workspaceId, "volume").then(withoutManaged),
    listResources(db, workspaceId, "server"),
  ]);
  return Promise.all(
    volumes.map(async (volume) =>
      toVolumeView(volume, servers, await monthlyCentsOf(volume.data, pricing)),
    ),
  );
}

// Volumes without prices, for the Home overview. It refreshes every few seconds.
export async function listVolumeSummaries(db: DbOrTx, workspaceId: string) {
  const [volumes, servers] = await Promise.all([
    listResources(db, workspaceId, "volume").then(withoutManaged),
    listResources(db, workspaceId, "server"),
  ]);
  return volumes.map((volume) => {
    const view = toVolumeView(volume, servers, null);
    return {
      id: view.id,
      name: view.name,
      sizeGb: view.sizeGb,
      status: view.status,
      serverId: view.server?.id ?? null,
    };
  });
}

export async function getVolume(
  db: DbOrTx,
  workspaceId: string,
  id: string,
  pricing?: PricingCache,
) {
  const volume = await getResource(db, workspaceId, "volume", id);
  if (!volume) return null;
  const servers = await listResources(db, workspaceId, "server");
  const view = toVolumeView(
    volume,
    servers,
    await monthlyCentsOf(volume.data, pricing),
  );
  return { ...view, mount: mountCommands(view) };
}

// Servers a volume can attach to. The UI filters them by the volume's location.
export async function listAttachTargets(db: DbOrTx, workspaceId: string) {
  const servers = withoutManaged(
    await listResources(db, workspaceId, "server"),
  );
  return servers.map((server) => ({
    id: server.id,
    name: server.name,
    location: server.data.location,
    status: server.data.status,
  }));
}

export async function quoteVolumePrice(
  input: { sizeGb: number; location: string },
  pricing?: PricingCache,
) {
  const quote = await (await billing()).quoteVolume(input, pricing);
  return {
    monthlyCents: quote.monthlyCents,
    hourlyMillicents: quote.lines.reduce(
      (sum, line) => sum + line.hourlyMillicents,
      0,
    ),
  };
}
