import type { CloudDeps } from "~/features/cloud-resources/server/service";
import type { DbOrTx } from "~/platform/db";
import type { CloudProvider } from "~/providers/hetzner/capabilities";
import { TRPCError } from "@trpc/server";
import { eq, inArray, or, sql } from "drizzle-orm";
import {
  defaultCloudDeps,
  getResource,
  getResourceProvider,
  listResources,
  updateResourceData,
} from "~/features/cloud-resources/server/service";
import { zoneStatusOf } from "~/features/dns/dns";
import { DnsZone } from "~/features/dns/server/schema";

export function zoneNotFound() {
  return new TRPCError({ code: "NOT_FOUND", message: "Zone not found." });
}

// A zone of the workspace, by Orbit ID.
export async function getOwnedZone(
  db: DbOrTx,
  workspaceId: string,
  id: string,
) {
  const zone = await getResource(db, workspaceId, "zone", id);
  if (!zone) throw zoneNotFound();
  return zone;
}

// A zone in any workspace whose name equals, contains or lies inside this name.
export async function findOverlappingZone(db: DbOrTx, name: string) {
  const [row] = await db
    .select({ name: DnsZone.name, workspaceId: DnsZone.workspaceId })
    .from(DnsZone)
    .where(
      or(
        eq(DnsZone.name, name),
        sql`${name} like '%.' || ${DnsZone.name}`,
        sql`${DnsZone.name} like '%.' || ${name}`,
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function claimZoneName(
  db: DbOrTx,
  input: { resourceId: string; workspaceId: string; name: string },
) {
  await db.insert(DnsZone).values(input);
}

export async function releaseZoneName(db: DbOrTx, resourceId: string) {
  await db.delete(DnsZone).where(eq(DnsZone.resourceId, resourceId));
}

// Rewrites the record mirror and the zone mirror from Hetzner after a change.
export async function syncZone(
  db: DbOrTx,
  provider: CloudProvider,
  zone: { id: string; hetznerId: string },
) {
  const hetznerId = Number(zone.hetznerId);
  const [fresh, recordSets] = await Promise.all([
    provider.getZone(hetznerId),
    provider.listRecordSets(hetznerId),
  ]);
  if (fresh) {
    await updateResourceData(db, { id: zone.id, kind: "zone", data: fresh });
  }
  await db
    .update(DnsZone)
    .set({ recordSets, recordsSyncedAt: new Date() })
    .where(eq(DnsZone.resourceId, zone.id));
  return recordSets;
}

interface RecordMirror {
  resourceId: string;
  recordSets: (typeof DnsZone.$inferSelect)["recordSets"];
  recordsSyncedAt: Date | null;
}

async function recordSetsOf(db: DbOrTx, resourceIds: string[]) {
  if (resourceIds.length === 0) return new Map<string, RecordMirror>();
  const rows = await db
    .select({
      resourceId: DnsZone.resourceId,
      recordSets: DnsZone.recordSets,
      recordsSyncedAt: DnsZone.recordsSyncedAt,
    })
    .from(DnsZone)
    .where(inArray(DnsZone.resourceId, resourceIds));
  return new Map(rows.map((row) => [row.resourceId, row]));
}

export async function listDnsZones(db: DbOrTx, workspaceId: string) {
  const zones = await listResources(db, workspaceId, "zone");
  const records = await recordSetsOf(
    db,
    zones.map((zone) => zone.id),
  );
  return zones.map((zone) => {
    const sets = records.get(zone.id)?.recordSets ?? [];
    return {
      id: zone.id,
      name: zone.data.name,
      status: zoneStatusOf(zone.data),
      ttl: zone.data.ttl,
      recordSetCount: sets.length,
      recordCount: sets.reduce((sum, set) => sum + set.records.length, 0),
      nameservers: zone.data.nameservers.assigned,
      createdAt: zone.createdAt,
    };
  });
}

// One zone with its records, plus the workspace's servers for the "point to server" shortcut.
export async function getDnsZone(
  db: DbOrTx,
  workspaceId: string,
  zoneId: string,
) {
  const zone = await getResource(db, workspaceId, "zone", zoneId);
  if (!zone) return null;
  const [records, servers] = await Promise.all([
    recordSetsOf(db, [zone.id]),
    listResources(db, workspaceId, "server"),
  ]);
  const row = records.get(zone.id);
  return {
    id: zone.id,
    name: zone.data.name,
    status: zoneStatusOf(zone.data),
    ttl: zone.data.ttl,
    nameservers: {
      assigned: zone.data.nameservers.assigned,
      delegated: zone.data.nameservers.delegated,
    },
    delegationStatus: zone.data.delegationStatus,
    recordsSyncedAt: row?.recordsSyncedAt ?? null,
    recordSets: (row?.recordSets ?? []).map((set) => ({
      name: set.name,
      type: set.type,
      ttl: set.ttl,
      values: set.records.map((record) => record.value),
      // Hetzner manages SOA and the zone's own NS records.
      managed: set.type === "SOA" || (set.name === "@" && set.type === "NS"),
    })),
    servers: servers.map((server) => ({
      id: server.id,
      name: server.name,
      ipv4: server.data.ipv4,
      ipv6: server.data.ipv6,
    })),
    createdAt: zone.createdAt,
  };
}

// The names of the workspace's zones, e.g. for managed certificates.
export async function listWorkspaceZoneNames(
  db: DbOrTx,
  workspaceId: string,
  projectId?: string,
) {
  const zones = await listResources(db, workspaceId, "zone");
  return zones
    .filter((zone) => !projectId || zone.hetznerProjectId === projectId)
    .map((zone) => zone.data.name);
}

// A live read of the zonefile. Orbit does not store zonefiles.
export async function exportZonefile(
  db: DbOrTx,
  workspaceId: string,
  zoneId: string,
  deps: CloudDeps = defaultCloudDeps,
) {
  const zone = await getOwnedZone(db, workspaceId, zoneId);
  const provider = await getResourceProvider(db, zone, deps);
  return {
    name: zone.data.name,
    zonefile: await provider.exportZonefile(Number(zone.hetznerId)),
  };
}

// Reads the zone and its records from Hetzner again, e.g. to see a new delegation status.
export async function refreshZone(
  db: DbOrTx,
  workspaceId: string,
  zoneId: string,
  deps: CloudDeps = defaultCloudDeps,
) {
  const zone = await getOwnedZone(db, workspaceId, zoneId);
  const provider = await getResourceProvider(db, zone, deps);
  await syncZone(db, provider, zone);
  return { id: zone.id };
}

// For tests: the record mirror of one zone.
export async function readZoneRecordSets(db: DbOrTx, resourceId: string) {
  const [row] = await db
    .select({ recordSets: DnsZone.recordSets })
    .from(DnsZone)
    .where(eq(DnsZone.resourceId, resourceId));
  return row?.recordSets ?? null;
}
