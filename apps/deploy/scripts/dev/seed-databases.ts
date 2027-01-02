// Seeds managed databases for the dev user, so the Databases pages have data in development.
// No agent ever connects in dev, so these rows stand in for what heartbeats would write.
// Run: node_modules/.bin/dotenv -- node_modules/.bin/tsx scripts/dev/seed-databases.ts [email]
import { randomBytes, randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";

import type { AgentMetrics } from "../../src/features/databases/agent-protocol";
import { closeIdentityConnection } from "../../src/features/accounts/server/identity-db";
import { CloudResource } from "../../src/features/cloud-resources/server/schema";
import {
  DatabaseBackup,
  DatabaseCredentialReveal,
  DatabaseRestore,
  DatabaseTestRestore,
  ManagedDatabase,
} from "../../src/features/databases/server/schema";
import { managedCopyKey } from "../../src/features/offsite-backups/offsite-backups";
import { findDeployWorkspaceForEmail } from "../../src/features/workspaces/server/service";
import { db, pool } from "../../src/platform/db";
import { env } from "../../src/platform/env";
import { secrets } from "../../src/platform/secrets";
import { requireDevelopment } from "./require-development";

// Fixed IDs, so test links stay the same and a rerun replaces the rows.
const MAIN_ID = "5eed0000-0000-4000-8000-000000000001";
const COPY_ID = "5eed0000-0000-4000-8000-000000000002";
const REVEAL_ID = "5eed0000-0000-4000-8000-0000000000a1";
const RESTORE_ID = "5eed0000-0000-4000-8000-0000000000b1";
const TEST_RESTORE_IDS = [
  "5eed0000-0000-4000-8000-0000000000c1",
  "5eed0000-0000-4000-8000-0000000000c2",
];

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const GB = 1e9;

function metrics(
  now: Date,
  input: {
    connections: number;
    usedGb: number;
    totalGb: number;
    databases: [string, number][];
  },
): AgentMetrics {
  return {
    collectedAt: new Date(now.getTime() - 20_000).toISOString(),
    postgres: {
      up: true,
      version: "17.6",
      inRecovery: false,
      connections: input.connections,
      maxConnections: 100,
      databases: input.databases.map(([name, bytes]) => ({
        name,
        sizeBytes: bytes,
      })),
    },
    disk: {
      path: "/var/lib/postgresql",
      totalBytes: input.totalGb * GB,
      usedBytes: input.usedGb * GB,
    },
  };
}

function backupsFor(databaseId: string, now: Date) {
  const rows: (typeof DatabaseBackup.$inferInsert)[] = [];
  for (let daysAgo = 0; daysAgo < 14; daysAgo += 1) {
    const createdAt = new Date(now.getTime() - daysAgo * DAY);
    createdAt.setUTCHours(1, 4, 0, 0);
    if (createdAt > now) continue;
    const failed = daysAgo === 6;
    rows.push({
      databaseId,
      commandId: randomUUID(),
      objectKey: managedCopyKey(databaseId, createdAt),
      status: failed ? "failed" : "uploaded",
      parts: failed ? null : 1,
      sizeBytes: failed ? null : 143_208_117 - daysAgo * 1_310_442,
      error: failed ? "The upload answered 503." : null,
      createdAt,
      finishedAt: new Date(createdAt.getTime() + 2 * MINUTE),
    });
  }
  return rows;
}

async function main() {
  requireDevelopment(env.APP_ENV);
  const email = process.argv[2] ?? "mari@soroi.test";
  const found = await findDeployWorkspaceForEmail(db, email);
  if (!found) {
    throw new Error(
      `${email} has no Soroi workspace with Deploy. Run pnpm workspace:enable ${email} first.`,
    );
  }
  const person = { id: found.userId };
  const membership = { workspaceId: found.workspaceId };
  const workspaceId = membership.workspaceId;
  const [resource] = await db
    .select({ projectId: CloudResource.hetznerProjectId })
    .from(CloudResource)
    .where(eq(CloudResource.workspaceId, workspaceId))
    .limit(1);
  if (!resource)
    throw new Error(
      "The workspace has no cloud resources yet. Launch a server first.",
    );

  const now = new Date();
  const ids = [MAIN_ID, COPY_ID];
  // Cascades remove backups, restores, test restores and reveals.
  await db
    .delete(DatabaseRestore)
    .where(inArray(DatabaseRestore.targetDatabaseId, ids));
  await db.delete(ManagedDatabase).where(inArray(ManagedDatabase.id, ids));

  const common = {
    workspaceId,
    engine: "postgres" as const,
    version: "17",
    hetznerProjectId: resource.projectId,
    location: "fsn1",
    serverType: "cx23",
    volumeGb: 20,
    port: 5432,
    adminRole: "app_admin",
    defaultDatabase: "app",
    // Null keeps the stale-agent job from marking these rows degraded. Metrics carry the times.
    lastHeartbeatAt: null,
  };
  await db.insert(ManagedDatabase).values([
    {
      ...common,
      id: MAIN_ID,
      name: "main",
      status: "available",
      host: "10.0.1.5",
      latestMetrics: metrics(now, {
        connections: 12,
        usedGb: 6.4,
        totalGb: 20,
        databases: [
          ["app", 412_000_000],
          ["shop", 96_000_000],
          ["postgres", 7_600_000],
        ],
      }),
      lastTestRestoreAt: new Date(now.getTime() - 3 * DAY),
      createdAt: new Date(now.getTime() - 16 * DAY),
    },
    {
      ...common,
      id: COPY_ID,
      name: "main-restore",
      status: "available",
      host: "10.0.1.6",
      restoredFromId: MAIN_ID,
      latestMetrics: metrics(now, {
        connections: 1,
        usedGb: 5.9,
        totalGb: 20,
        databases: [
          ["app", 398_000_000],
          ["shop", 95_000_000],
        ],
      }),
      lastTestRestoreAt: now,
      createdAt: new Date(now.getTime() - 3 * HOUR),
    },
  ]);
  const backups = await db
    .insert(DatabaseBackup)
    .values(backupsFor(MAIN_ID, now))
    .returning({ id: DatabaseBackup.id });
  const backupId = backups[0]?.id ?? "";
  await db.insert(DatabaseRestore).values({
    id: RESTORE_ID,
    workspaceId,
    sourceDatabaseId: MAIN_ID,
    targetDatabaseId: COPY_ID,
    backupId,
    status: "done",
    createdAt: new Date(now.getTime() - 3 * HOUR),
    finishedAt: new Date(now.getTime() - 2 * HOUR),
  });
  const passed = (index: number, daysAgo: number) => {
    const finishedAt = new Date(now.getTime() - daysAgo * DAY);
    return {
      id: TEST_RESTORE_IDS[index],
      databaseId: MAIN_ID,
      status: "passed" as const,
      backupId,
      checkedTables: 23,
      checkedRows: 184_302,
      scheduledAt: new Date(finishedAt.getTime() - 40 * MINUTE),
      startedAt: new Date(finishedAt.getTime() - 35 * MINUTE),
      finishedAt,
      workerDeletedAt: finishedAt,
    };
  };
  await db.insert(DatabaseTestRestore).values([passed(0, 3), passed(1, 10)]);
  await db.insert(DatabaseCredentialReveal).values({
    id: REVEAL_ID,
    databaseId: MAIN_ID,
    workspaceId,
    userId: person.id,
    role: "app_admin",
    database: "app",
    encryptedPassword: secrets.encrypt(randomBytes(18).toString("base64url")),
    expiresAt: new Date(now.getTime() + 7 * DAY),
  });
  console.log(
    `Seeded databases for ${email}: main ${MAIN_ID}, main-restore ${COPY_ID}.`,
  );
}

try {
  await main();
} finally {
  await closeIdentityConnection();
  await pool.end();
}
