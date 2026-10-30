// Seeds managed databases for the pilot user, so the Databases pages have data in development.
// No agent ever connects in dev, so these rows stand in for what heartbeats would write.
// Run: node_modules/.bin/dotenv -- node_modules/.bin/tsx scripts/dev/seed-databases.ts [email]
import { randomBytes } from "node:crypto";
import { eq, inArray } from "drizzle-orm";

import type { AgentMetrics } from "../../src/features/databases/agent-protocol";
import { user } from "../../src/features/accounts/server/auth-schema";
import { CloudResource } from "../../src/features/cloud-resources/server/schema";
import {
  DatabaseBackup,
  DatabaseCredentialReveal,
  DatabaseRestore,
  DatabaseTestRestore,
  ManagedDatabase,
} from "../../src/features/databases/server/schema";
import { WorkspaceMember } from "../../src/features/workspaces/server/schema";
import { db, pool } from "../../src/platform/db";
import { env } from "../../src/platform/env";
import { secrets } from "../../src/platform/secrets";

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

function stamp(date: Date) {
  return date
    .toISOString()
    .slice(0, 19)
    .replaceAll("-", "")
    .replace("T", "-")
    .replaceAll(":", "");
}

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
    backup: {
      info: null,
      lastArchivedAt: new Date(now.getTime() - 2 * MINUTE).toISOString(),
      lastFailedArchiveAt: null,
      failedArchiveCount: 0,
    },
    sentinel: {
      seq: 4210,
      writtenAt: new Date(now.getTime() - MINUTE).toISOString(),
    },
  };
}

// Weekly full backups at 02:00 UTC and daily differentials in between, over the last 14 days.
function backupsFor(databaseId: string, now: Date) {
  const rows: (typeof DatabaseBackup.$inferInsert)[] = [];
  let full: string | null = null;
  for (let daysAgo = 13; daysAgo >= 0; daysAgo -= 1) {
    const start = new Date(now.getTime() - daysAgo * DAY);
    start.setUTCHours(2, 0, 0, 0);
    if (start > now) continue;
    const isFull = full === null || daysAgo % 7 === 6;
    const label: string = isFull
      ? `${stamp(start)}F`
      : `${full}_${stamp(start)}D`;
    if (isFull) full = label;
    rows.push({
      databaseId,
      label,
      type: isFull ? "full" : "diff",
      startedAt: start,
      stoppedAt: new Date(start.getTime() + (isFull ? 9 : 2) * MINUTE),
      sizeBytes: isFull ? 520_000_000 : 38_000_000,
      repoSizeBytes: isFull ? 140_000_000 : 9_000_000,
      walStart: "000000010000000000000010",
      walStop: "000000010000000000000011",
      error: false,
    });
  }
  return rows;
}

async function main() {
  if (env.APP_ENV !== "development") {
    throw new Error("This seed runs only with APP_ENV=development.");
  }
  const email = process.argv[2] ?? "pilot@orbit.test";
  const [person] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, email));
  if (!person) throw new Error(`No user ${email}. Sign up first.`);
  const [membership] = await db
    .select({ workspaceId: WorkspaceMember.workspaceId })
    .from(WorkspaceMember)
    .where(eq(WorkspaceMember.userId, person.id));
  if (!membership) throw new Error(`${email} has no workspace.`);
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
    encryptedBackupCipherPass: secrets.encrypt(
      randomBytes(32).toString("base64url"),
    ),
    backupBucket: "orbit-dev-fsn1",
    backupRetentionDays: 14,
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
      backupRepoPath: `/${MAIN_ID}`,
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
      backupRepoPath: `/${COPY_ID}`,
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
  await db.insert(DatabaseBackup).values(backupsFor(MAIN_ID, now));
  await db.insert(DatabaseRestore).values({
    id: RESTORE_ID,
    workspaceId,
    sourceDatabaseId: MAIN_ID,
    targetDatabaseId: COPY_ID,
    targetType: "time",
    targetTime: new Date(now.getTime() - 2 * DAY),
    status: "done",
    createdAt: new Date(now.getTime() - 3 * HOUR),
    finishedAt: new Date(now.getTime() - 2 * HOUR),
  });
  const passed = (index: number, daysAgo: number) => {
    const finishedAt = new Date(now.getTime() - daysAgo * DAY);
    const targetTime = new Date(finishedAt.getTime() - 2 * DAY - 5 * HOUR);
    return {
      id: TEST_RESTORE_IDS[index],
      databaseId: MAIN_ID,
      status: "passed" as const,
      targetTime,
      checkedTables: 23,
      checkedRows: 184_302,
      checks: (["latest", "point-in-time"] as const).map((name) => ({
        name,
        target:
          name === "latest"
            ? { type: "latest" as const }
            : { type: "time" as const, time: targetTime.toISOString() },
        ok: true,
        error: null,
        restoredBackup: null,
        amcheckOk: true,
        amcheckOutput: "",
        sentinel: null,
        tableCounts: [],
        durationMs: 412_000,
      })),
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
  await pool.end();
}
