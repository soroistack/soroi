import { randomBytes } from "node:crypto";
import type {
  CloudResourceRow,
  WorkspaceCloud,
} from "~/features/cloud-resources/server/service";
import type { SecretBox } from "~/features/databases/server/agent-commands";
import type { BackupStorageConfig } from "~/features/databases/server/backup-storage";
import type { DatabaseQuote } from "~/features/databases/server/database-quote";
import type {
  ExecuteContext,
  WorkspaceRow,
} from "~/features/operations/server/define-operation";
import type { ServerDeps } from "~/features/servers/server/service";
import type { DbOrTx } from "~/platform/db";
import type { Action } from "~/providers/hetzner/actions";
import type { Server } from "~/providers/hetzner/resources/servers";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import {
  callHetzner,
  ensureSystemFirewall,
  finishActions,
  getResource,
  listResources,
  markGone,
  recordResource,
  refreshServerLinks,
} from "~/features/cloud-resources/server/service";
import { POSTGRES_PORT } from "~/features/databases/databases";
import { pgDataPath } from "~/features/databases/engines/postgres/cloud-init";
import { postgresEngine } from "~/features/databases/engines/postgres/postgres-engine";
import { agentBinaryFromEnv } from "~/features/databases/server/agent-binary";
import { defaultSecretBox } from "~/features/databases/server/agent-commands";
import {
  backupStorageFromEnv,
  bucketFor,
  repoSettingsFor,
} from "~/features/databases/server/backup-storage";
import {
  closeDatabaseUsage,
  openDatabaseUsage,
} from "~/features/databases/server/database-quote";
import { ManagedDatabase } from "~/features/databases/server/schema";
import { findLocation } from "~/features/locations/locations";
import {
  firstSubnet,
  parseCidr,
  rangesOverlap,
} from "~/features/networks/ip-ranges";
import { networkZoneOf } from "~/features/networks/networks";
import { generateToken, hashToken } from "~/platform/encryption";
import { hasHetznerCode } from "~/providers/hetzner/errors";

// Test deps: a fake Hetzner, a manual clock, a price list, and stand-ins for env-backed settings.
export interface DatabaseDeps extends ServerDeps {
  backupStorage?: () => Promise<BackupStorageConfig>;
  secretBox?: () => Promise<SecretBox>;
  agentBinary?: () => Promise<{ sha256: string } | null>;
  // Dokkr's public URL, which agents call.
  baseUrl?: () => Promise<string>;
  appEnv?: () => Promise<string>;
}

export const DATABASE_IMAGE = "ubuntu-24.04";
export const BOOTSTRAP_TOKEN_TTL_MS = 6 * 60 * 60 * 1000;
export const DATABASE_LABEL = "dokkr.database";

// Placeholder sha256 when the agent is not built. Production refuses it: a real server would refuse the download.
const UNBUILT_AGENT_SHA = "0".repeat(64);

export async function loadDeps(deps: DatabaseDeps) {
  const envModule = async () => (await import("~/platform/env")).env;
  return {
    storage: await (deps.backupStorage ?? backupStorageFromEnv)(),
    box: await (deps.secretBox ?? defaultSecretBox)(),
    agentBinary: await (deps.agentBinary ?? agentBinaryFromEnv)(),
    baseUrl: deps.baseUrl ? await deps.baseUrl() : (await envModule()).BASE_URL,
    appEnv: deps.appEnv ? await deps.appEnv() : (await envModule()).APP_ENV,
  };
}

export type LoadedDeps = Awaited<ReturnType<typeof loadDeps>>;

export function cityOf(location: string) {
  return findLocation(location)?.city ?? location;
}

export function generateCipherPass() {
  return randomBytes(48).toString("base64url");
}

// The server types Dokkr offers for databases. The agent is built for x86 only.
export async function resolveServerType(
  ctx: { db: DbOrTx; workspace: WorkspaceRow },
  input: { serverType: string; location: string },
  deps: DatabaseDeps,
) {
  const { getCreateOptions } =
    await import("~/features/servers/server/service");
  const options = await getCreateOptions(ctx.db, ctx.workspace, deps);
  const type = options.serverTypes.find(
    (entry) => entry.name === input.serverType,
  );
  if (!type) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Unknown server type "${input.serverType}".`,
    });
  }
  if (type.architecture !== "x86") {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Managed databases run on x86 server types only.",
    });
  }
  if (!type.availableIn.includes(input.location)) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: `${type.name.toUpperCase()} is not available in ${cityOf(input.location)} right now. Pick another size or location.`,
    });
  }
  return type;
}

export function requireBucket(storage: BackupStorageConfig, location: string) {
  const bucket = bucketFor(storage, location);
  if (!bucket) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: `Managed databases are not available in ${cityOf(location)} yet. Backups need a storage bucket there.`,
    });
  }
  return bucket;
}

// The network a database joins: the one asked for, or the workspace's network with a subnet in the
// location's zone, or none yet (execute then creates "default").
export async function findNetwork(
  db: DbOrTx,
  workspaceId: string,
  input: { networkId?: string; location: string },
) {
  const zone = networkZoneOf(input.location);
  if (!zone) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Unknown location." });
  }
  const hasZone = (network: CloudResourceRow<"network">) =>
    network.data.subnets.some((subnet) => subnet.networkZone === zone);
  if (input.networkId) {
    const network = await getResource(
      db,
      workspaceId,
      "network",
      input.networkId,
    );
    if (!network) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Network not found." });
    }
    if (!hasZone(network)) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: `Network "${network.name}" has no subnet in ${zone}. Add one first or pick another network.`,
      });
    }
    return { network, zone };
  }
  const networks = (await listResources(db, workspaceId, "network")).filter(
    hasZone,
  );
  const network =
    networks.find((entry) => entry.name === "default") ?? networks[0] ?? null;
  return { network, zone };
}

const DEFAULT_NETWORK_RANGES = [
  "10.0.0.0/16",
  "10.10.0.0/16",
  "10.20.0.0/16",
  "172.16.0.0/16",
];

// Creates the workspace's default network with a subnet in the zone. Picks a range no other workspace network uses.
export async function createDefaultNetwork(
  ctx: Pick<ExecuteContext, "db" | "workspace">,
  cloud: WorkspaceCloud,
  zone: string,
) {
  const existing = await listResources(ctx.db, ctx.workspace.id, "network");
  const used = existing.flatMap((network) => {
    const parsed = parseCidr(network.data.ipRange);
    return parsed.ok ? [parsed.range] : [];
  });
  const ipRange = DEFAULT_NETWORK_RANGES.find((cidr) => {
    const parsed = parseCidr(cidr);
    return (
      parsed.ok && !used.some((range) => rangesOverlap(range, parsed.range))
    );
  });
  if (!ipRange) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message:
        "Soroi Deploy found no free private range for a default network. Pick a network.",
    });
  }
  const names = new Set(existing.map((network) => network.name));
  const name = names.has("default") ? `default-${zone}` : "default";
  const network = await callHetzner(
    "Soroi Deploy could not create the network.",
    () =>
      cloud.provider.createNetwork({
        name: cloud.toHetznerName(name),
        ipRange,
        labels: cloud.labels,
        subnets: [
          { ipRange: firstSubnet(ipRange) ?? undefined, networkZone: zone },
        ],
      }),
  );
  return recordResource(ctx.db, {
    workspaceId: ctx.workspace.id,
    projectId: cloud.projectId,
    kind: "network",
    data: network,
    name,
  });
}

export function firewallRules(input: {
  publicAccess: boolean;
  allowedCidrs: string[];
}) {
  if (!input.publicAccess || input.allowedCidrs.length === 0) return [];
  return [
    {
      direction: "in" as const,
      protocol: "tcp" as const,
      port: String(POSTGRES_PORT),
      sourceIps: input.allowedCidrs,
      destinationIps: [],
      description: "Postgres, TLS only",
    },
  ];
}

export interface ProvisionInput {
  database: typeof ManagedDatabase.$inferSelect;
  role: "database" | "restore";
  network: CloudResourceRow<"network">;
  serverType: { name: string; cores: number; memoryGb: number };
  quote: DatabaseQuote;
}

// Creates the firewall, volume and server of a database, records them and stores their IDs.
// On failure it deletes what it created, so a failed create leaves nothing billed.
export async function provisionDatabaseServer(
  ctx: ExecuteContext,
  cloud: WorkspaceCloud,
  input: ProvisionInput,
  deps: DatabaseDeps,
  loaded: LoadedDeps,
) {
  const { db, workspace } = ctx;
  const { database } = input;
  const agentSha = loaded.agentBinary?.sha256 ?? null;
  if (!agentSha && loaded.appEnv === "production") {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message:
        "Managed databases are not available right now. Try again later.",
    });
  }
  const created: {
    firewallId?: number;
    volumeId?: number;
    serverId?: number;
    billedServer?: Server;
  } = {};
  const provider = cloud.provider;
  try {
    const firewall = await callHetzner(
      "Soroi Deploy could not create the database firewall.",
      () =>
        provider.createFirewall({
          name: cloud.toHetznerName(`db-${database.name}`),
          labels: { ...cloud.labels, [DATABASE_LABEL]: database.id },
          rules: firewallRules(database),
        }),
    );
    created.firewallId = firewall.id;
    const firewallRow = await recordResource(db, {
      workspaceId: workspace.id,
      projectId: cloud.projectId,
      kind: "firewall",
      data: firewall,
      managedBy: `database:${database.id}`,
      name: `db-${database.name}`,
    });

    const volume = await callHetzner(
      "Soroi Deploy could not create the data volume.",
      () =>
        provider.createVolume({
          name: cloud.toHetznerName(`db-${database.name}-data`),
          sizeGb: database.volumeGb,
          location: database.location,
          labels: { ...cloud.labels, [DATABASE_LABEL]: database.id },
        }),
    );
    created.volumeId = volume.volume.id;
    await finishActions(
      ctx,
      { projectId: cloud.projectId, provider, clock: deps.clock },
      [volume.action, ...volume.nextActions],
    );
    const volumeRow = await recordResource(db, {
      workspaceId: workspace.id,
      projectId: cloud.projectId,
      kind: "volume",
      data: volume.volume,
      managedBy: `database:${database.id}`,
      name: `db-${database.name}-data`,
    });

    const bootstrapToken = generateToken("odb");
    const repo = repoSettingsFor(loaded.storage, {
      location: database.location,
      bucket: database.backupBucket,
      repoPath: database.backupRepoPath,
      cipherPass: loaded.box.decrypt(database.encryptedBackupCipherPass),
      retentionDays: database.backupRetentionDays,
    });
    const userData = postgresEngine.renderUserData({
      role: input.role,
      baseUrl: loaded.baseUrl,
      bootstrapToken,
      agentSha256: agentSha ?? UNBUILT_AGENT_SHA,
      pgVersion: database.version,
      stanza: postgresEngine.backupSetName,
      server: {
        memoryGb: input.serverType.memoryGb,
        cores: input.serverType.cores,
      },
      volumeId: volume.volume.id,
      privateNetworkCidr: input.network.data.ipRange,
      publicAccess: database.publicAccess,
      allowedCidrs: database.allowedCidrs,
      pgbackrestConfig: postgresEngine.renderBackupConfig({
        repo,
        stanza: postgresEngine.backupSetName,
        pgDataPath: pgDataPath(database.version),
        processMax: Math.max(
          1,
          Math.min(4, Math.floor(input.serverType.cores / 2)),
        ),
        archiveAsync: true,
      }),
    });

    const egress = await ensureSystemFirewall(db, cloud.projectId, deps);
    // No SSH key: SSH is off on database servers. Hetzner returns a root password, which Dokkr drops.
    const server = await callHetzner(
      "Soroi Deploy could not create the database server.",
      () =>
        provider.createServer({
          name: cloud.toHetznerName(`db-${database.name}`),
          serverType: input.serverType.name,
          image: DATABASE_IMAGE,
          location: database.location,
          userData,
          labels: { ...cloud.labels, [DATABASE_LABEL]: database.id },
          networkIds: [Number(input.network.hetznerId)],
          firewallIds: [egress.firewallId, firewall.id],
          volumeIds: [volume.volume.id],
          startAfterCreate: true,
          publicNet: { enableIpv4: true, enableIpv6: true },
        }),
    );
    created.serverId = server.server.id;
    // Billing opens as soon as the server exists. Everything after this is bookkeeping.
    await openDatabaseUsage(db, {
      workspaceId: workspace.id,
      projectId: cloud.projectId,
      server: server.server,
      volumeHetznerId: volume.volume.id,
      quote: input.quote,
    });
    created.billedServer = server.server;
    await ctx.trackActions(
      cloud.projectId,
      [server.action, ...server.nextActions].map((action) => ({
        id: action.id,
        command: action.command,
      })),
    );
    const serverRow = await recordResource(db, {
      workspaceId: workspace.id,
      projectId: cloud.projectId,
      kind: "server",
      data: server.server,
      managedBy: `database:${database.id}`,
      name: `db-${database.name}`,
    });
    await recordServerLinks(db, provider, {
      workspaceId: workspace.id,
      projectId: cloud.projectId,
      server: server.server,
      managedBy: `database:${database.id}`,
    });
    const privateIp =
      server.server.privateNetworks.find(
        (entry) => entry.networkId === Number(input.network.hetznerId),
      )?.ip ?? null;
    const [updated] = await db
      .update(ManagedDatabase)
      .set({
        serverResourceId: serverRow.id,
        volumeResourceId: volumeRow.id,
        networkResourceId: input.network.id,
        firewallResourceId: firewallRow.id,
        privateNetworkCidr: input.network.data.ipRange,
        host: privateIp,
        publicHost: server.server.ipv4,
        bootstrapTokenHash: hashToken(bootstrapToken),
        bootstrapExpiresAt: new Date(Date.now() + BOOTSTRAP_TOKEN_TTL_MS),
      })
      .where(eq(ManagedDatabase.id, database.id))
      .returning();
    if (!updated)
      throw new Error(`Managed database ${database.id} disappeared.`);
    return {
      database: updated,
      server: server.server,
      serverRow,
      volume: volume.volume,
      volumeRow,
      firewallRow,
    };
  } catch (error) {
    await cleanUp(provider, created);
    if (created.billedServer) {
      await closeDatabaseUsage(db, {
        workspaceId: workspace.id,
        projectId: cloud.projectId,
        server: created.billedServer,
        serverHetznerId: String(created.billedServer.id),
        volumeHetznerId:
          created.volumeId === undefined ? null : String(created.volumeId),
      });
    }
    throw error;
  }
}

// Mirror reads after create are best effort: billing is already open, so a failed read loses nothing.
async function recordServerLinks(
  db: DbOrTx,
  provider: WorkspaceCloud["provider"],
  target: {
    workspaceId: string;
    projectId: string;
    server: Server;
    managedBy: string;
  },
) {
  try {
    for (const ipId of [
      target.server.primaryIpv4Id,
      target.server.primaryIpv6Id,
    ]) {
      if (ipId === null) continue;
      const ip = await provider.getPrimaryIp(ipId);
      if (ip) {
        await recordResource(db, {
          workspaceId: target.workspaceId,
          projectId: target.projectId,
          kind: "primary_ip",
          data: ip,
          managedBy: target.managedBy,
        });
      }
    }
    await refreshServerLinks(db, provider, {
      workspaceId: target.workspaceId,
      projectId: target.projectId,
      servers: [target.server],
    });
  } catch (error) {
    console.error(
      `Soroi Deploy could not refresh the links of server ${target.server.id}`,
      error,
    );
  }
}

async function cleanUp(
  provider: WorkspaceCloud["provider"],
  created: { firewallId?: number; volumeId?: number; serverId?: number },
) {
  const ignoreMissing = async (call: () => Promise<unknown>) => {
    try {
      await call();
    } catch (error) {
      if (!hasHetznerCode(error, "not_found"))
        console.error("Database cleanup failed", error);
    }
  };
  if (created.serverId !== undefined) {
    const serverId = created.serverId;
    await ignoreMissing(async () => {
      const action = await provider.deleteServer(serverId);
      if (action) await provider.waitForAction(action.id);
    });
  }
  if (created.volumeId !== undefined) {
    const volumeId = created.volumeId;
    await ignoreMissing(() => provider.deleteVolume(volumeId));
  }
  if (created.firewallId !== undefined) {
    const firewallId = created.firewallId;
    await ignoreMissing(() => provider.deleteFirewall(firewallId));
  }
}

// Deletes the server, then its volume and firewall. Hetzner detaches the volume and firewall when the server goes.
export async function deleteDatabaseResources(
  ctx: ExecuteContext,
  database: typeof ManagedDatabase.$inferSelect,
  deps: DatabaseDeps,
) {
  const { db, workspace } = ctx;
  const ids = [
    database.serverResourceId,
    database.volumeResourceId,
    database.firewallResourceId,
  ];
  const [server, volume, firewall] = await Promise.all([
    ids[0]
      ? getResource(db, workspace.id, "server", ids[0], {
          includeManaged: true,
        })
      : null,
    ids[1]
      ? getResource(db, workspace.id, "volume", ids[1], {
          includeManaged: true,
        })
      : null,
    ids[2]
      ? getResource(db, workspace.id, "firewall", ids[2], {
          includeManaged: true,
        })
      : null,
  ]);
  const { getResourceProvider } =
    await import("~/features/cloud-resources/server/service");
  const provider = await getResourceProvider(
    db,
    { hetznerProjectId: database.hetznerProjectId },
    deps,
  );
  const target = {
    projectId: database.hetznerProjectId,
    provider,
    clock: deps.clock,
  };
  const gone = async (call: () => Promise<Action | null | void>) => {
    try {
      const action = await call();
      if (action) await finishActions(ctx, target, [action]);
    } catch (error) {
      if (!hasHetznerCode(error, "not_found")) throw error;
    }
  };
  if (server) {
    await gone(() => provider.deleteServer(Number(server.hetznerId)));
    await markGone(db, server.id);
    const ips = await listResources(db, workspace.id, "primary_ip");
    for (const ip of ips) {
      if (
        ip.hetznerProjectId === server.hetznerProjectId &&
        ip.data.assignee?.id === Number(server.hetznerId) &&
        ip.data.autoDelete
      ) {
        await markGone(db, ip.id);
      }
    }
  }
  if (volume) {
    await gone(() => provider.deleteVolume(Number(volume.hetznerId)));
    await markGone(db, volume.id);
  }
  if (firewall) {
    await gone(() => provider.deleteFirewall(Number(firewall.hetznerId)));
    await markGone(db, firewall.id);
  }
  return { server, volume, firewall };
}

// The source's repository, for a restore server or a test-restore worker. It only reads from it.
export function sourceRepoConfig(
  loaded: LoadedDeps,
  source: typeof ManagedDatabase.$inferSelect,
) {
  return postgresEngine.renderBackupConfig({
    repo: repoSettingsFor(loaded.storage, {
      location: source.location,
      bucket: source.backupBucket,
      repoPath: source.backupRepoPath,
      cipherPass: loaded.box.decrypt(source.encryptedBackupCipherPass),
      retentionDays: source.backupRetentionDays,
    }),
    stanza: postgresEngine.backupSetName,
    pgDataPath: pgDataPath(source.version),
    processMax: 2,
    archiveAsync: false,
    logPath: null,
  });
}
