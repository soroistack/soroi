import type {
  CloudResourceData,
  CloudResourceKind,
} from "~/features/cloud-resources/cloud-resources";
import type { FetchedResource } from "~/features/cloud-resources/server/mirror-diff";
import type { CloudDeps } from "~/features/cloud-resources/server/project-providers";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import {
  and,
  asc,
  count,
  eq,
  inArray,
  isNotNull,
  isNull,
  like,
  lt,
  max,
} from "drizzle-orm";
import { z } from "zod/v4";
import { CLOUD_RESOURCE_KINDS } from "~/features/cloud-resources/cloud-resources";
import { systemEgressRules } from "~/features/cloud-resources/egress-rules";
import { diffMirror } from "~/features/cloud-resources/server/mirror-diff";
import { defaultCloudDeps } from "~/features/cloud-resources/server/project-providers";
import {
  describeResource,
  listResourcesOfKind,
} from "~/features/cloud-resources/server/resource-fields";
import {
  fromHetznerName,
  LABEL_MANAGED,
  LABEL_SYSTEM,
  toHetznerName,
  workspaceLabels,
} from "~/features/cloud-resources/server/resource-naming";
import { CloudResource } from "~/features/cloud-resources/server/schema";
import { hasHetznerCode } from "~/providers/hetzner/errors";

export {
  defaultCloudDeps,
  hetznerProjectProviders,
} from "~/features/cloud-resources/server/project-providers";
export type {
  CloudDeps,
  ProjectProviderFactory,
} from "~/features/cloud-resources/server/project-providers";
export type { ProjectProviders } from "~/features/cloud-resources/server/resource-fields";
export {
  fromHetznerName,
  LABEL_MANAGED,
  LABEL_SYSTEM,
  LABEL_WORKSPACE,
  toHetznerName,
  workspaceLabels,
  workspaceTag,
} from "~/features/cloud-resources/server/resource-naming";
export {
  systemEgressRules,
  validateTenantOutboundRules,
} from "~/features/cloud-resources/egress-rules";
export {
  callHetzner,
  explainHetznerError,
  finishActions,
  getOwnedServer,
  refreshServer,
  refreshServerLinks,
  serverNotFound,
} from "~/features/cloud-resources/server/hetzner-actions";
export type { NetworkingDeps } from "~/features/cloud-resources/server/hetzner-actions";

type ResourceRow = typeof CloudResource.$inferSelect;

export type CloudResourceRow<K extends CloudResourceKind = CloudResourceKind> =
  Omit<ResourceRow, "kind" | "data"> & { kind: K; data: CloudResourceData<K> };

// The jsonb column holds the domain object that recordResource stored for this kind.
function typed<K extends CloudResourceKind>(row: ResourceRow) {
  return row as unknown as CloudResourceRow<K>;
}

export const CAPACITY_MESSAGE = "Dokkr is at capacity, try later.";

// The Hetzner project of a workspace, ready for interactive calls. Places the workspace on first use.
export async function getWorkspaceCloud(
  db: DbOrTx,
  workspace: { id: string; hetznerProjectId: string | null },
  deps: CloudDeps = defaultCloudDeps,
) {
  let projectId = workspace.hetznerProjectId;
  if (!projectId) {
    // Placement runs its own transaction with row locks, so it needs the pool, not a transaction.
    if (!("$client" in db)) {
      throw new Error("Place the workspace before opening a transaction.");
    }
    // Loaded on use, because the project pool reads the server env.
    const { assignWorkspaceToProject } =
      await import("~/features/project-pool/server/service");
    const placed = await assignWorkspaceToProject(db, workspace.id);
    if (!placed.ok) {
      if (placed.reason === "no_capacity") {
        return {
          ok: false as const,
          reason: "no_capacity" as const,
          message: CAPACITY_MESSAGE,
        };
      }
      throw new Error(`Workspace ${workspace.id} does not exist.`);
    }
    projectId = placed.projectId;
  }
  const providers = await deps.providers(db, projectId, "interactive");
  const workspaceId = workspace.id;
  return {
    ok: true as const,
    projectId,
    provider: providers.cloud,
    storageBox: providers.storageBox,
    labels: workspaceLabels(workspaceId),
    toHetznerName: (name: string) => toHetznerName(workspaceId, name),
    fromHetznerName: (hetznerName: string) =>
      fromHetznerName(workspaceId, hetznerName),
  };
}

export type WorkspaceCloud = Extract<
  Awaited<ReturnType<typeof getWorkspaceCloud>>,
  { ok: true }
>;

// For operation execute(): a full pool is an expected refusal that the user reads.
export async function requireWorkspaceCloud(
  ...args: Parameters<typeof getWorkspaceCloud>
): Promise<WorkspaceCloud> {
  const cloud = await getWorkspaceCloud(...args);
  if (!cloud.ok) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: cloud.message,
    });
  }
  return cloud;
}

function ownerFilter(workspaceId: string | null) {
  return workspaceId === null
    ? isNull(CloudResource.workspaceId)
    : eq(CloudResource.workspaceId, workspaceId);
}

// Stores a resource right after Dokkr created it in Hetzner. workspaceId null marks a system resource.
export async function recordResource<K extends CloudResourceKind>(
  db: DbOrTx,
  input: {
    workspaceId: string | null;
    projectId: string;
    kind: K;
    data: CloudResourceData<K>;
    // Defaults to the Hetzner name without the workspace prefix.
    name?: string;
    // e.g. "database:<id>". Tenant operations then refuse the row.
    managedBy?: string;
  },
): Promise<CloudResourceRow<K>> {
  const fields = describeResource(input.kind, input.data);
  const name =
    input.name ??
    (input.workspaceId
      ? fromHetznerName(input.workspaceId, fields.hetznerName)
      : fields.hetznerName);
  const now = new Date();
  const values = {
    name,
    hetznerName: fields.hetznerName,
    data: input.data,
    status: fields.status,
    location: fields.location,
    syncedAt: now,
    goneAt: null,
    ...(input.managedBy === undefined ? {} : { managedBy: input.managedBy }),
  };
  const [row] = await db
    .insert(CloudResource)
    .values({
      ...values,
      workspaceId: input.workspaceId,
      hetznerProjectId: input.projectId,
      kind: input.kind,
      hetznerId: fields.hetznerId,
    })
    // The sync may adopt the resource first. Then this write updates that row.
    .onConflictDoUpdate({
      target: [
        CloudResource.hetznerProjectId,
        CloudResource.kind,
        CloudResource.hetznerId,
      ],
      set: values,
      setWhere: ownerFilter(input.workspaceId),
    })
    .returning();
  if (!row) {
    throw new Error(
      `Hetzner ${input.kind} ${fields.hetznerId} is already recorded for another owner.`,
    );
  }
  return typed<K>(row);
}

// Writes fresh data after a change through Hetzner. Pass name when the display name changed.
export async function updateResourceData<K extends CloudResourceKind>(
  db: DbOrTx,
  input: { id: string; kind: K; data: CloudResourceData<K>; name?: string },
) {
  const fields = describeResource(input.kind, input.data);
  const [row] = await db
    .update(CloudResource)
    .set({
      data: input.data,
      hetznerName: fields.hetznerName,
      status: fields.status,
      location: fields.location,
      syncedAt: new Date(),
      ...(input.name === undefined ? {} : { name: input.name }),
    })
    .where(
      and(eq(CloudResource.id, input.id), eq(CloudResource.kind, input.kind)),
    )
    .returning();
  return row ? typed<K>(row) : null;
}

// Points a workspace's row at another Hetzner resource, e.g. an own server that turns out to be
// a cloud server. The row ID stays, so everything that refers to the row stays linked.
export async function relinkResource<K extends CloudResourceKind>(
  db: DbOrTx,
  input: {
    id: string;
    workspaceId: string;
    kind: K;
    projectId: string;
    data: CloudResourceData<K>;
  },
) {
  const fields = describeResource(input.kind, input.data);
  const now = new Date();
  const [row] = await db
    .update(CloudResource)
    .set({
      hetznerProjectId: input.projectId,
      hetznerId: fields.hetznerId,
      hetznerName: fields.hetznerName,
      data: input.data,
      status: fields.status,
      location: fields.location,
      syncedAt: now,
    })
    .where(
      and(
        eq(CloudResource.id, input.id),
        eq(CloudResource.workspaceId, input.workspaceId),
        eq(CloudResource.kind, input.kind),
        isNull(CloudResource.goneAt),
      ),
    )
    .returning();
  return row ? typed<K>(row) : null;
}

// Ops scripts only: live rows of every workspace with this Dokkr ID or display name.
export async function findResourcesByIdOrName<K extends CloudResourceKind>(
  db: DbOrTx,
  kind: K,
  idOrName: string,
) {
  const rows = await db
    .select()
    .from(CloudResource)
    .where(
      and(
        eq(CloudResource.kind, kind),
        isNull(CloudResource.goneAt),
        isNotNull(CloudResource.workspaceId),
        z.uuid().safeParse(idOrName).success
          ? eq(CloudResource.id, idOrName)
          : eq(CloudResource.name, idOrName),
      ),
    );
  return rows.map((row) => typed<K>(row));
}

// True when any row, of any owner and gone or not, holds this Hetzner resource.
export async function isHetznerIdRecorded(
  db: DbOrTx,
  input: { projectId: string; kind: CloudResourceKind; hetznerId: string },
) {
  const [row] = await db
    .select({ id: CloudResource.id })
    .from(CloudResource)
    .where(
      and(
        eq(CloudResource.hetznerProjectId, input.projectId),
        eq(CloudResource.kind, input.kind),
        eq(CloudResource.hetznerId, input.hetznerId),
      ),
    );
  return row !== undefined;
}

// The provider of the project that holds a resource, for interactive calls on that resource.
export async function getResourceProvider(
  db: DbOrTx,
  resource: { hetznerProjectId: string },
  deps: CloudDeps = defaultCloudDeps,
) {
  const providers = await deps.providers(
    db,
    resource.hetznerProjectId,
    "interactive",
  );
  return providers.cloud;
}

// Call after Hetzner deleted the resource. The row stays for history and billing.
export async function markGone(db: DbOrTx, id: string) {
  const now = new Date();
  await db
    .update(CloudResource)
    .set({ goneAt: now, syncedAt: now })
    .where(eq(CloudResource.id, id));
}

// When each of these resources went from Hetzner. Resources that still exist are left out.
export async function goneTimes(db: DbOrTx, ids: string[]) {
  if (ids.length === 0) return new Map<string, Date>();
  const rows = await db
    .select({ id: CloudResource.id, goneAt: CloudResource.goneAt })
    .from(CloudResource)
    .where(
      and(inArray(CloudResource.id, ids), isNotNull(CloudResource.goneAt)),
    );
  return new Map(
    rows.flatMap((row) => (row.goneAt ? [[row.id, row.goneAt] as const] : [])),
  );
}

export async function listResources<K extends CloudResourceKind>(
  db: DbOrTx,
  workspaceId: string,
  kind: K,
): Promise<CloudResourceRow<K>[]> {
  const rows = await db
    .select()
    .from(CloudResource)
    .where(
      and(
        eq(CloudResource.workspaceId, workspaceId),
        eq(CloudResource.kind, kind),
        isNull(CloudResource.goneAt),
      ),
    )
    .orderBy(asc(CloudResource.createdAt), asc(CloudResource.id));
  return rows.map((row) => typed<K>(row));
}

// Rows another Dokkr feature runs for the tenant, such as a managed database's server.
export function isOrbitManaged(row: { managedBy: string | null }) {
  return row.managedBy !== null;
}

// For tenant lists and pickers: managed rows are shown on their owner's page instead.
export function withoutManaged<T extends { managedBy: string | null }>(
  rows: T[],
) {
  return rows.filter((row) => !isOrbitManaged(row));
}

// The refusal for tenant operations on a managed row. The owner's name comes from its feature.
export async function managedRefusal(db: DbOrTx, managedBy: string) {
  const [owner = "", ownerId = ""] = managedBy.split(":");
  let label = "a Dokkr service";
  if (owner === "database") {
    const { managedDatabaseLabel } =
      await import("~/features/databases/server/service");
    label = `managed database ${await managedDatabaseLabel(db, ownerId)}`;
  }
  return new TRPCError({
    code: "PRECONDITION_FAILED",
    message: `This is part of ${label}. Manage it on its database page.`,
  });
}

// By Dokkr ID. Returns null for another workspace's resource, a gone one or a malformed ID.
// A row that Dokkr manages for another feature throws the managed refusal, unless includeManaged is set.
// Tenant plans and executes both load rows here, so this one check covers every feature.
export async function getResource<K extends CloudResourceKind>(
  db: DbOrTx,
  workspaceId: string,
  kind: K,
  id: string,
  options: { includeManaged?: boolean } = {},
): Promise<CloudResourceRow<K> | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await db
    .select()
    .from(CloudResource)
    .where(
      and(
        eq(CloudResource.id, id),
        eq(CloudResource.workspaceId, workspaceId),
        eq(CloudResource.kind, kind),
        isNull(CloudResource.goneAt),
      ),
    );
  if (!row) return null;
  if (row.managedBy !== null && !options.includeManaged) {
    throw await managedRefusal(db, row.managedBy);
  }
  return typed<K>(row);
}

// For links between resources, e.g. the volumes a server reports. Null when the workspace does not own it.
export async function findResourceByHetznerId<K extends CloudResourceKind>(
  db: DbOrTx,
  input: {
    workspaceId: string;
    projectId: string;
    kind: K;
    hetznerId: string | number;
  },
): Promise<CloudResourceRow<K> | null> {
  const [row] = await db
    .select()
    .from(CloudResource)
    .where(
      and(
        eq(CloudResource.workspaceId, input.workspaceId),
        eq(CloudResource.hetznerProjectId, input.projectId),
        eq(CloudResource.kind, input.kind),
        eq(CloudResource.hetznerId, String(input.hetznerId)),
        isNull(CloudResource.goneAt),
      ),
    );
  return row ? typed<K>(row) : null;
}

// Live resources of one kind per location code, e.g. { fsn1: 2 }.
// "own" counts the workspace's own resources. "databases" counts servers that run a managed database.
export async function countByLocation(
  db: DbOrTx,
  workspaceId: string,
  kind: CloudResourceKind = "server",
  scope: "own" | "databases" = "own",
) {
  const rows = await db
    .select({ location: CloudResource.location, total: count() })
    .from(CloudResource)
    .where(
      and(
        eq(CloudResource.workspaceId, workspaceId),
        eq(CloudResource.kind, kind),
        isNull(CloudResource.goneAt),
        isNotNull(CloudResource.location),
        scope === "own"
          ? isNull(CloudResource.managedBy)
          : like(CloudResource.managedBy, "database:%"),
      ),
    )
    .groupBy(CloudResource.location);
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (row.location) counts.set(row.location, row.total);
  }
  return counts;
}

export const SYSTEM_EGRESS_FIREWALL_NAME = "orbit-system-egress";
const SYSTEM_EGRESS_LABELS = {
  [LABEL_SYSTEM]: "egress",
  [LABEL_MANAGED]: "true",
};

// The Dokkr egress firewall of a project. Servers get it on create, so they cannot send mail on
// TCP 25 or 465. Created once per project and kept in cloud_resource with no workspace.
export async function ensureSystemFirewall(
  db: DbOrTx,
  projectId: string,
  deps: CloudDeps = defaultCloudDeps,
): Promise<{ firewallId: number; resourceId: string }> {
  const [existing] = await db
    .select({ id: CloudResource.id, hetznerId: CloudResource.hetznerId })
    .from(CloudResource)
    .where(
      and(
        eq(CloudResource.hetznerProjectId, projectId),
        eq(CloudResource.kind, "firewall"),
        isNull(CloudResource.workspaceId),
        eq(CloudResource.hetznerName, SYSTEM_EGRESS_FIREWALL_NAME),
        isNull(CloudResource.goneAt),
      ),
    );
  if (existing) {
    return {
      firewallId: Number(existing.hetznerId),
      resourceId: existing.id,
    };
  }

  const { cloud } = await deps.providers(db, projectId, "interactive");
  let firewall;
  try {
    firewall = await cloud.createFirewall({
      name: SYSTEM_EGRESS_FIREWALL_NAME,
      labels: SYSTEM_EGRESS_LABELS,
      rules: systemEgressRules(),
    });
  } catch (error) {
    // A parallel call or a lost write created it already. Hetzner names are unique per project.
    if (!hasHetznerCode(error, "uniqueness_error")) throw error;
    const found = await cloud.listFirewalls({
      labelSelector: `${LABEL_SYSTEM}=egress`,
    });
    firewall = found.find((item) => item.name === SYSTEM_EGRESS_FIREWALL_NAME);
    if (!firewall) {
      throw new Error(
        `Firewall ${SYSTEM_EGRESS_FIREWALL_NAME} exists in project ${projectId} without Dokkr labels.`,
        { cause: error },
      );
    }
  }
  const row = await recordResource(db, {
    workspaceId: null,
    projectId,
    kind: "firewall",
    data: firewall,
  });
  return { firewallId: firewall.id, resourceId: row.id };
}

export interface SyncSummary {
  updated: number;
  unchanged: number;
  gone: number;
  adopted: number;
  failedKinds: CloudResourceKind[];
}

// Refreshes the mirror of one project with one paginated list per kind, at background priority.
// A failed list skips its kind, so a Hetzner error never marks resources gone.
export async function syncProjectMirror(
  db: DbOrTx,
  input: {
    projectId: string;
    placedWorkspaceIds: ReadonlySet<string>;
    kinds?: readonly CloudResourceKind[];
  },
  deps: CloudDeps = defaultCloudDeps,
): Promise<SyncSummary> {
  const providers = await deps.providers(db, input.projectId, "background");
  const summary: SyncSummary = {
    updated: 0,
    unchanged: 0,
    gone: 0,
    adopted: 0,
    failedKinds: [],
  };
  for (const kind of input.kinds ?? CLOUD_RESOURCE_KINDS) {
    const listedAt = new Date();
    let fetched: FetchedResource[];
    try {
      const items = await listResourcesOfKind(kind, providers);
      fetched = items.map((data) => ({
        fields: describeResource(kind, data),
        data,
      }));
    } catch (error) {
      console.error(
        `Mirror sync could not list ${kind} in project ${input.projectId}`,
        error,
      );
      summary.failedKinds.push(kind);
      continue;
    }
    const known = await db
      .select({
        id: CloudResource.id,
        hetznerId: CloudResource.hetznerId,
        workspaceId: CloudResource.workspaceId,
        syncedAt: CloudResource.syncedAt,
        goneAt: CloudResource.goneAt,
        data: CloudResource.data,
      })
      .from(CloudResource)
      .where(
        and(
          eq(CloudResource.hetznerProjectId, input.projectId),
          eq(CloudResource.kind, kind),
        ),
      );
    // Rows written after listedAt are newer than the list. Every write below re-checks that.
    const diff = diffMirror({
      known,
      fetched,
      placedWorkspaceIds: input.placedWorkspaceIds,
      listedAt,
    });

    for (const update of diff.updates) {
      const { fields, data } = update.resource;
      await db
        .update(CloudResource)
        .set({
          name: update.workspaceId
            ? fromHetznerName(update.workspaceId, fields.hetznerName)
            : fields.hetznerName,
          hetznerName: fields.hetznerName,
          data,
          status: fields.status,
          location: fields.location,
          syncedAt: listedAt,
          goneAt: null,
        })
        .where(
          and(
            eq(CloudResource.id, update.rowId),
            lt(CloudResource.syncedAt, listedAt),
          ),
        );
    }
    if (diff.unchanged.length > 0) {
      await db
        .update(CloudResource)
        .set({ syncedAt: listedAt })
        .where(
          and(
            inArray(CloudResource.id, diff.unchanged),
            lt(CloudResource.syncedAt, listedAt),
          ),
        );
    }
    if (diff.gones.length > 0) {
      const gone = await db
        .update(CloudResource)
        .set({ goneAt: listedAt, syncedAt: listedAt })
        .where(
          and(
            inArray(CloudResource.id, diff.gones),
            lt(CloudResource.syncedAt, listedAt),
          ),
        )
        .returning({ hetznerId: CloudResource.hetznerId });
      // Resources deleted outside Dokkr must stop billing. Loaded lazily: billing reads env.
      if (gone.length > 0) {
        const billing = await import("~/features/billing/server/service");
        await billing.closeUsageForGoneResources(db, {
          projectId: input.projectId,
          kind,
          hetznerIds: gone.map((row) => row.hetznerId),
          at: listedAt,
        });
      }
    }
    for (const adoption of diff.adoptions) {
      const { fields, data } = adoption.resource;
      await db
        .insert(CloudResource)
        .values({
          workspaceId: adoption.workspaceId,
          hetznerProjectId: input.projectId,
          kind,
          hetznerId: fields.hetznerId,
          name: adoption.workspaceId
            ? fromHetznerName(adoption.workspaceId, fields.hetznerName)
            : fields.hetznerName,
          hetznerName: fields.hetznerName,
          data,
          status: fields.status,
          location: fields.location,
          syncedAt: listedAt,
        })
        .onConflictDoNothing();
    }
    summary.updated += diff.updates.length;
    summary.unchanged += diff.unchanged.length;
    summary.gone += diff.gones.length;
    summary.adopted += diff.adoptions.length;
  }
  return summary;
}

// Superadmin: live resources per Hetzner project and kind, with the newest mirror write.
// The mirror sync moves syncedAt on every row it sees, so that time is the last sync.
export function platformResourceStats(db: DbOrTx) {
  return db
    .select({
      projectId: CloudResource.hetznerProjectId,
      kind: CloudResource.kind,
      total: count(),
      lastSyncedAt: max(CloudResource.syncedAt),
    })
    .from(CloudResource)
    .where(isNull(CloudResource.goneAt))
    .groupBy(CloudResource.hetznerProjectId, CloudResource.kind);
}

// Superadmin: live resources per workspace, Dokkr-managed ones included.
export async function resourceCountsByWorkspace(
  db: DbOrTx,
  workspaceIds: string[],
) {
  if (workspaceIds.length === 0) return new Map<string, number>();
  const rows = await db
    .select({ workspaceId: CloudResource.workspaceId, total: count() })
    .from(CloudResource)
    .where(
      and(
        inArray(CloudResource.workspaceId, workspaceIds),
        isNull(CloudResource.goneAt),
      ),
    )
    .groupBy(CloudResource.workspaceId);
  return new Map(
    rows.flatMap((row) =>
      row.workspaceId ? [[row.workspaceId, row.total]] : [],
    ),
  );
}
