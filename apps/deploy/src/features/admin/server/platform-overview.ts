import type { CloudResourceKind } from "~/features/cloud-resources/cloud-resources";
import type { DbOrTx } from "~/platform/db";
import { signupStats } from "~/features/accounts/server/service";
import { jobsWithRuns, listJobRuns } from "~/features/admin/server/job-runs";
import {
  failedDeployments,
  silentAppServers,
} from "~/features/apps/server/service";
import { listPlatformAuditEvents } from "~/features/audit/server/service";
import { listBackupBoxes } from "~/features/backup-boxes/server/service";
import {
  getPlatformBillingOverview,
  stripeStatus,
} from "~/features/billing/server/service";
import { platformResourceStats } from "~/features/cloud-resources/server/service";
import {
  listFailedTestRestores,
  silentDatabases,
} from "~/features/databases/server/service";
import { listRegistrarBalances } from "~/features/domains/server/service";
import { listProjects } from "~/features/project-pool/server/service";
import { countWorkspaces } from "~/features/workspaces/server/service";
import { env } from "~/platform/env";
import { backgroundJobs } from "~/platform/jobs";
import { liveHealth } from "~/platform/live-health";
import { cloudRateLimitOf } from "~/providers/hetzner/project-clients";

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
// Agents report every 30 s. Five quiet minutes means one is gone, not slow.
export const SILENT_AFTER_MS = 5 * MINUTE_MS;
const TEST_RESTORE_WINDOW_DAYS = 30;

async function infrastructure(db: DbOrTx, now: Date) {
  const [projects, resourceRows, boxes] = await Promise.all([
    listProjects(db),
    platformResourceStats(db),
    listBackupBoxes(db),
  ]);
  const projectNames = new Map(
    projects.map((project) => [project.id, project.name]),
  );
  return {
    projects: projects.map((project) => {
      const rows = resourceRows.filter((row) => row.projectId === project.id);
      const resources: Partial<Record<CloudResourceKind, number>> = {};
      for (const row of rows) resources[row.kind] = row.total;
      const synced = rows
        .flatMap((row) =>
          row.lastSyncedAt ? [row.lastSyncedAt.getTime()] : [],
        )
        .sort((a, b) => b - a)[0];
      return {
        id: project.id,
        name: project.name,
        purpose: project.purpose,
        acceptsWorkspaces: project.acceptsWorkspaces,
        maxWorkspaces: project.maxWorkspaces,
        workspaceCount: project.workspaceCount,
        resources,
        resourceTotal: rows.reduce((sum, row) => sum + row.total, 0),
        lastSyncedAt: synced === undefined ? null : new Date(synced),
        rateLimit: cloudRateLimitOf(project.id, now.getTime()),
      };
    }),
    // Explicit fields: the box row also holds host keys and IDs the panel does not need.
    backupBoxes: boxes.map((box) => ({
      id: box.id,
      projectId: box.hetznerProjectId,
      projectName: projectNames.get(box.hetznerProjectId) ?? null,
      name: box.name,
      location: box.location,
      usedBytes: box.usedBytes,
      capacityBytes: box.capacityBytes,
      subaccountCount: box.subaccountCount,
      subaccountLimit: box.subaccountLimit,
      acceptsAccounts: box.acceptsAccounts,
      statsSyncedAt: box.statsSyncedAt,
    })),
    objectStorage: {
      configured: Boolean(env.BACKUP_S3_ACCESS_KEY && env.BACKUP_S3_SECRET_KEY),
      locations: Object.keys(env.BACKUP_S3_BUCKETS).sort(),
    },
  };
}

async function health(db: DbOrTx, now: Date) {
  const silentBefore = new Date(now.getTime() - SILENT_AFTER_MS);
  const [api, databases, appServers, deploys, restores, balances, runs] =
    await Promise.all([
      liveHealth(),
      silentDatabases(db, silentBefore),
      silentAppServers(db, silentBefore),
      failedDeployments(db, new Date(now.getTime() - DAY_MS)),
      listFailedTestRestores(
        db,
        new Date(now.getTime() - TEST_RESTORE_WINDOW_DAYS * DAY_MS),
      ),
      listRegistrarBalances(db),
      listJobRuns(db),
    ]);
  return {
    api: api.body,
    silentDatabases: databases,
    silentAppServers: appServers,
    failedDeployments: deploys,
    // The error text stays out: it comes from the worker and is long.
    failedTestRestores: {
      windowDays: TEST_RESTORE_WINDOW_DAYS,
      total: restores.length,
      recent: restores.slice(0, 10).map((restore) => ({
        id: restore.id,
        databaseId: restore.databaseId,
        databaseName: restore.databaseName,
        workspaceId: restore.workspaceId,
        finishedAt: restore.finishedAt,
      })),
    },
    registrarBalances: balances.map((balance) => ({
      registrar: balance.registrar,
      balanceEurCents: balance.balanceEurCents,
      checkedAt: balance.checkedAt,
      lowSince: balance.lowSince,
    })),
    jobs: jobsWithRuns(backgroundJobs, runs, now),
  };
}

// The superadmin overview. Only operator procedures call it: it holds net costs and platform totals.
export async function getPlatformOverview(db: DbOrTx, now = new Date()) {
  const [users, workspaces, money, infra, healthView, operatorActions, events] =
    await Promise.all([
      signupStats(db, now),
      countWorkspaces(db),
      getPlatformBillingOverview(db, now),
      infrastructure(db, now),
      health(db, now),
      listPlatformAuditEvents(db, { actorType: "operator", limit: 8 }),
      listPlatformAuditEvents(db, { limit: 8 }),
    ]);
  const { projectedByWorkspace: _, cards, unpaid, ...moneyView } = money;
  return {
    generatedAt: now,
    users,
    workspaces: {
      ...workspaces,
      total: workspaces.active + workspaces.suspended,
      withCard: cards.active,
      cardFailed: cards.failed,
      unpaid,
    },
    money: { ...moneyView, stripe: stripeStatus() },
    infrastructure: infra,
    health: healthView,
    activity: {
      operatorActions: operatorActions.items,
      recentEvents: events.items,
    },
  };
}

export type PlatformOverview = Awaited<ReturnType<typeof getPlatformOverview>>;
