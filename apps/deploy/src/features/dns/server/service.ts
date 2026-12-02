import type { CloudDeps } from "~/features/cloud-resources/server/service";
import type { ExecuteContext } from "~/features/operations/server/define-operation";
import type { DbOrTx } from "~/platform/db";
import type { CloudProvider } from "~/providers/hetzner/capabilities";
import type { Clock } from "~/providers/hetzner/clock";
import { TRPCError } from "@trpc/server";
import { eq, inArray, or, sql } from "drizzle-orm";
import {
  defaultCloudDeps,
  explainHetznerError,
  finishActions,
  getResource,
  getResourceProvider,
  listResources,
  recordResource,
  requireWorkspaceCloud,
  updateResourceData,
} from "~/features/cloud-resources/server/service";
import { serversPointedAt, zoneStatusOf } from "~/features/dns/dns";
import { DnsZone } from "~/features/dns/server/schema";
import { hasHetznerCode } from "~/providers/hetzner/errors";

export function zoneNotFound() {
  return new TRPCError({ code: "NOT_FOUND", message: "Zone not found." });
}

// A zone of the workspace, by Dokkr ID.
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

// The workspace's zones with the servers their A and AAAA records point at, for the Home overview.
export async function listZoneTargets(
  db: DbOrTx,
  workspaceId: string,
  servers: readonly { id: string; ipv4: string | null; ipv6: string | null }[],
) {
  const zones = await listResources(db, workspaceId, "zone");
  const records = await recordSetsOf(
    db,
    zones.map((zone) => zone.id),
  );
  return zones.map((zone) => ({
    id: zone.id,
    name: zone.data.name,
    status: zoneStatusOf(zone.data),
    serverIds: serversPointedAt(
      records.get(zone.id)?.recordSets ?? [],
      servers,
    ),
  }));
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

// A live read of the zonefile. Dokkr does not store zonefiles.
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

export function zoneTaken(name: string) {
  return new TRPCError({
    code: "CONFLICT",
    message: `Soroi Deploy cannot host ${name}: it or a domain around it is already a zone in Soroi Deploy.`,
  });
}

// Refuses a domain that any workspace already hosts, or a parent or subdomain of one.
export async function assertFreeDomain(db: DbOrTx, name: string) {
  if (await findOverlappingZone(db, name)) throw zoneTaken(name);
}

// Creates a Hetzner DNS zone for the workspace and records it. Runs inside an operation's execute.
export async function createHostedZone(
  ctx: Pick<ExecuteContext, "db" | "workspace" | "trackActions">,
  input: { name: string; ttl: number },
  deps: CloudDeps & { clock?: Clock } = defaultCloudDeps,
) {
  const { db, workspace } = ctx;
  await assertFreeDomain(db, input.name);
  const cloud = await requireWorkspaceCloud(db, workspace, deps);
  const existing = await cloud.provider.getZone(input.name);
  if (existing) throw zoneTaken(input.name);
  let created;
  try {
    created = await cloud.provider.createZone({
      name: input.name,
      ttl: input.ttl,
      labels: cloud.labels,
    });
  } catch (error) {
    if (hasHetznerCode(error, "uniqueness_error")) throw zoneTaken(input.name);
    throw explainHetznerError(error, "Soroi Deploy could not create the zone.");
  }
  // Zones keep their real name. A prefix would change the domain.
  const row = await recordResource(db, {
    workspaceId: workspace.id,
    projectId: cloud.projectId,
    kind: "zone",
    data: created.zone,
    name: created.zone.name,
  });
  await claimZoneName(db, {
    resourceId: row.id,
    workspaceId: workspace.id,
    name: created.zone.name,
  });
  const zoneTarget = {
    projectId: cloud.projectId,
    provider: cloud.provider,
    clock: deps.clock,
  };
  await finishActions(ctx, zoneTarget, [created.action]);
  await syncZone(db, cloud.provider, row);
  return {
    id: row.id,
    name: created.zone.name,
    nameservers: created.zone.nameservers.assigned,
  };
}

// The workspace's own zone for this exact name, or null.
export async function findWorkspaceZone(
  db: DbOrTx,
  workspaceId: string,
  name: string,
) {
  const zones = await listResources(db, workspaceId, "zone");
  const zone = zones.find((entry) => entry.data.name === name);
  return zone
    ? {
        id: zone.id,
        name: zone.data.name,
        nameservers: zone.data.nameservers.assigned,
      }
    : null;
}

// Deletes every record set the workspace made in a zone. SOA and the zone's own NS records stay.
// Operators use it to stop an abusive domain from resolving while its registration stays.
export async function clearZoneRecords(
  ctx: Pick<ExecuteContext, "db" | "workspace" | "trackActions">,
  zoneId: string,
  deps: CloudDeps & { clock?: Clock } = defaultCloudDeps,
) {
  const zone = await getOwnedZone(ctx.db, ctx.workspace.id, zoneId);
  const provider = await getResourceProvider(ctx.db, zone, deps);
  const hetznerId = Number(zone.hetznerId);
  const sets = await provider.listRecordSets(hetznerId);
  const removable = sets.filter(
    (set) => set.type !== "SOA" && !(set.name === "@" && set.type === "NS"),
  );
  const actions = [];
  for (const set of removable) {
    actions.push(
      await provider.deleteRecordSet({
        zone: hetznerId,
        name: set.name,
        type: set.type,
      }),
    );
  }
  await finishActions(
    ctx,
    { projectId: zone.hetznerProjectId, provider, clock: deps.clock },
    actions,
  );
  await syncZone(ctx.db, provider, zone);
  return { zoneId: zone.id, removed: removable.length };
}
