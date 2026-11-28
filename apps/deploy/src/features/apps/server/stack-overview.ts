import type { DbOrTx } from "~/platform/db";
import type { Clock } from "~/providers/hetzner/clock";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { listSharedPostgresByServer } from "~/features/app-databases/server/service";
import { AppServer, App, Deployment } from "~/features/apps/server/schema";
import { listApps, rollbackOfNumber } from "~/features/apps/server/service";
import {
  listResources,
  withoutManaged,
} from "~/features/cloud-resources/server/service";
import { listDatabaseSummaries } from "~/features/databases/server/service";
import { listZoneTargets } from "~/features/dns/server/service";
import { serverMonthlyCents } from "~/features/servers/server/service";
import { listStorageBoxes } from "~/features/storage-boxes/server/service";
import { listVolumeSummaries } from "~/features/volumes/server/service";
import { systemClock } from "~/providers/hetzner/clock";

export const RECENT_DEPLOYMENTS = 8;

// The newest deployments across the workspace's apps, for the Home feed.
export async function listRecentDeployments(
  db: DbOrTx,
  workspaceId: string,
  limit = RECENT_DEPLOYMENTS,
) {
  const rows = await db
    .select({
      id: Deployment.id,
      appId: Deployment.appId,
      appName: App.name,
      number: Deployment.number,
      trigger: Deployment.trigger,
      status: Deployment.status,
      branch: Deployment.branch,
      commitSha: Deployment.commitSha,
      commitMessage: Deployment.commitMessage,
      commitAuthor: Deployment.commitAuthor,
      sourceImage: Deployment.sourceImage,
      rollbackOfNumber,
      createdAt: Deployment.createdAt,
      startedAt: Deployment.startedAt,
      finishedAt: Deployment.finishedAt,
    })
    .from(Deployment)
    .innerJoin(App, eq(App.id, Deployment.appId))
    .where(and(eq(Deployment.workspaceId, workspaceId), isNull(App.deletedAt)))
    .orderBy(desc(Deployment.createdAt))
    .limit(limit);
  return rows.map((row) => ({
    ...row,
    durationMs:
      row.startedAt && row.finishedAt
        ? row.finishedAt.getTime() - row.startedAt.getTime()
        : null,
  }));
}

// Everything the Home stack map and its detail card show: servers with live load and their
// shared Postgres, their apps, managed databases with the private networks they share with
// servers, domains, extra disks and file storage.
export async function getStackOverview(db: DbOrTx, workspaceId: string) {
  const [
    serverRows,
    apps,
    databases,
    recentDeployments,
    volumes,
    boxes,
    sharedPostgres,
  ] = await Promise.all([
    listResources(db, workspaceId, "server"),
    listApps(db, workspaceId),
    listDatabaseSummaries(db, workspaceId),
    listRecentDeployments(db, workspaceId),
    listVolumeSummaries(db, workspaceId),
    listStorageBoxes(db, workspaceId),
    listSharedPostgresByServer(db, workspaceId),
  ]);
  const tenantServers = withoutManaged(serverRows);
  const zones = await listZoneTargets(
    db,
    workspaceId,
    tenantServers.map((row) => ({
      id: row.id,
      ipv4: row.data.ipv4,
      ipv6: row.data.ipv6,
    })),
  );
  const profiles = tenantServers.length
    ? await db
        .select({
          serverResourceId: AppServer.serverResourceId,
          status: AppServer.status,
          latestMetrics: AppServer.latestMetrics,
        })
        .from(AppServer)
        .where(
          and(
            eq(AppServer.workspaceId, workspaceId),
            inArray(
              AppServer.serverResourceId,
              tenantServers.map((row) => row.id),
            ),
          ),
        )
    : [];
  const profileOf = new Map(profiles.map((row) => [row.serverResourceId, row]));
  const prices = await Promise.all(
    tenantServers.map((row) => serverMonthlyCents(row.data)),
  );
  // Hetzner network IDs are per project, so the key carries the project.
  const networksOf = (row: (typeof serverRows)[number]) =>
    row.data.privateNetworks.map(
      (net) => `${row.hetznerProjectId}:${net.networkId}`,
    );

  return {
    servers: tenantServers.map((row, index) => {
      const profile = profileOf.get(row.id);
      const metrics = profile?.latestMetrics ?? null;
      return {
        id: row.id,
        name: row.name,
        status: row.data.status,
        location: row.data.location,
        serverType: {
          name: row.data.serverType.name,
          cores: row.data.serverType.cores,
          memoryGb: row.data.serverType.memoryGb,
        },
        appServer: profile
          ? {
              status: profile.status,
              cpuPercent: metrics?.cpuPercent ?? null,
              memoryPercent:
                metrics && metrics.memoryTotalBytes > 0
                  ? (metrics.memoryUsedBytes / metrics.memoryTotalBytes) * 100
                  : null,
              memoryUsedBytes: metrics?.memoryUsedBytes ?? null,
              memoryTotalBytes: metrics?.memoryTotalBytes ?? null,
              diskUsedBytes: metrics?.diskUsedBytes ?? null,
              diskTotalBytes: metrics?.diskTotalBytes ?? null,
              diskFreeBytes: metrics?.diskFreeBytes ?? null,
            }
          : null,
        monthlyCents: prices[index] ?? null,
        networks: networksOf(row),
        sharedPostgres:
          sharedPostgres.find((entry) => entry.serverId === row.id) ?? null,
      };
    }),
    apps,
    databases: databases.map((database) => {
      const own = serverRows.find(
        (row) => row.managedBy === `database:${database.id}`,
      );
      return {
        id: database.id,
        name: database.name,
        status: database.status,
        location: database.location,
        engine: database.engine,
        version: database.version,
        serverType: database.serverType,
        volumeGb: database.volumeGb,
        networks: own ? networksOf(own) : [],
      };
    }),
    zones,
    volumes,
    storageBoxes: boxes.map((box) => ({
      id: box.id,
      name: box.name,
      status: box.status,
      sizeBytes: box.sizeBytes,
      usedBytes: box.usedBytes,
    })),
    recentDeployments,
  };
}

export type StackOverview = Awaited<ReturnType<typeof getStackOverview>>;

// The overview again whenever it changes, checked every few seconds while someone watches.
// The key covers every field, so new domains, records, disks and storage usage show live.
export async function* watchStackOverview(
  db: DbOrTx,
  args: {
    workspaceId: string;
    signal?: AbortSignal;
    clock?: Clock;
    intervalMs?: number;
    maxWatchMs?: number;
  },
): AsyncGenerator<{ key: string; overview: StackOverview }> {
  const clock = args.clock ?? systemClock;
  const deadline = clock.now() + (args.maxWatchMs ?? 30 * 60 * 1000);
  let last = "";
  while (!args.signal?.aborted && clock.now() < deadline) {
    const overview = await getStackOverview(db, args.workspaceId);
    const key = JSON.stringify(overview);
    if (key !== last) {
      last = key;
      yield { key: String(clock.now()), overview };
    }
    try {
      await clock.sleep(args.intervalMs ?? 5000, args.signal);
    } catch {
      return;
    }
  }
}
