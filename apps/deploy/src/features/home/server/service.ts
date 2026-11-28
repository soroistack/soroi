import type { DbOrTx } from "~/platform/db";
import { listDatabaseSummaries } from "~/features/databases/server/service";
import { listDnsZones } from "~/features/dns/server/service";
import { formatBytes } from "~/features/servers/format-metrics";
import { listServers } from "~/features/servers/server/service";
import {
  listStorageBoxes,
  quoteStorageBox,
} from "~/features/storage-boxes/server/service";
import { listVolumes } from "~/features/volumes/server/service";

const billing = () => import("~/features/billing/server/service");

async function priceOrNull(load: () => Promise<{ monthlyCents: number }>) {
  try {
    return (await load()).monthlyCents;
  } catch {
    // A type Hetzner no longer prices still runs. The row then shows no price.
    return null;
  }
}

function sum(values: (number | null)[]) {
  return values.reduce<number>((total, value) => total + (value ?? 0), 0);
}

// What runs in the workspace, by plain group, with today's monthly price of each item.
// Prices come from the same quote functions as the plans. Excludes VAT.
export async function getSetupOverview(db: DbOrTx, workspaceId: string) {
  const { quoteServer, quoteVolume } = await billing();
  const [servers, databases, zones, volumes, boxes] = await Promise.all([
    listServers(db, workspaceId),
    listDatabaseSummaries(db, workspaceId),
    listDnsZones(db, workspaceId),
    listVolumes(db, workspaceId),
    listStorageBoxes(db, workspaceId),
  ]);

  const databaseRows = await Promise.all(
    databases
      .filter((database) => database.status !== "deleted")
      .map(async (database) => {
        // The lines database.create bills: its server with both IPs, and its data volume.
        const monthlyCents = await priceOrNull(async () => {
          const [server, volume] = await Promise.all([
            quoteServer({
              serverType: database.serverType,
              location: database.location,
              primaryIpv4: true,
              primaryIpv6: true,
              backups: false,
            }),
            quoteVolume({
              sizeGb: database.volumeGb,
              location: database.location,
            }),
          ]);
          return { monthlyCents: server.monthlyCents + volume.monthlyCents };
        });
        return {
          id: database.id,
          name: database.name,
          status: database.status,
          detail: `Postgres ${database.version} · ${database.volumeGb} GB`,
          monthlyCents,
        };
      }),
  );

  const boxRows = await Promise.all(
    boxes.map(async (box) => ({
      id: box.id,
      name: box.name,
      status: box.status,
      detail: `File storage · ${formatBytes(box.sizeBytes)}`,
      monthlyCents: await priceOrNull(() =>
        quoteStorageBox({ type: box.type, location: box.location }),
      ),
      kind: "storage_box" as const,
    })),
  );

  const groups = {
    servers: servers.map((server) => ({
      id: server.id,
      name: server.name,
      status: server.status,
      detail: [server.ipv4, server.city].filter(Boolean).join(" · "),
      monthlyCents: server.monthlyCents,
    })),
    databases: databaseRows,
    domains: zones.map((zone) => ({
      id: zone.id,
      name: zone.name,
      status: zone.status,
      detail: `${zone.recordSetCount} records`,
      monthlyCents: 0,
    })),
    storage: [
      ...volumes.map((volume) => ({
        id: volume.id,
        name: volume.name,
        status: volume.status,
        detail: volume.server
          ? `Extra disk · ${volume.sizeGb} GB on ${volume.server.name}`
          : `Extra disk · ${volume.sizeGb} GB`,
        monthlyCents: volume.monthlyCents,
        kind: "volume" as const,
      })),
      ...boxRows,
    ],
  };

  const totals = {
    servers: sum(groups.servers.map((row) => row.monthlyCents)),
    databases: sum(groups.databases.map((row) => row.monthlyCents)),
    domains: 0,
    storage: sum(groups.storage.map((row) => row.monthlyCents)),
  };
  return {
    groups,
    totals,
    monthlyCents:
      totals.servers + totals.databases + totals.domains + totals.storage,
  };
}

export type SetupOverview = Awaited<ReturnType<typeof getSetupOverview>>;
