import type { DatabaseDeps } from "~/features/databases/server/provisioning";
import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray, isNull, lt, or } from "drizzle-orm";
import { defaultCloudDeps } from "~/features/cloud-resources/server/service";
import { recordDatabaseEvent } from "~/features/databases/server/agent-api";
import {
  backupStorageFromEnv,
  endpointUrlFor,
} from "~/features/databases/server/backup-storage";
import { ManagedDatabase } from "~/features/databases/server/schema";
import { expireReveals } from "~/features/databases/server/service";
import {
  cleanUpTestRestores,
  dueDatabases,
  startTestRestore,
} from "~/features/databases/server/test-restore";

// About six missed long polls.
export const STALE_AFTER_MS = 3 * 60 * 1000;
// A new server installs packages for a few minutes. After this long without the agent, the create failed.
export const PROVISION_TIMEOUT_MS = 45 * 60 * 1000;

// Marks databases whose agent went quiet. Postgres may still serve clients, but Dokkr cannot see or manage it.
export async function detectStaleAgents(db: DbOrTx, now: Date) {
  const staleBefore = new Date(now.getTime() - STALE_AFTER_MS);
  const stale = await db
    .update(ManagedDatabase)
    .set({
      status: "degraded",
      statusMessage: "The Soroi Deploy agent stopped reporting.",
    })
    .where(
      and(
        eq(ManagedDatabase.status, "available"),
        lt(ManagedDatabase.lastHeartbeatAt, staleBefore),
      ),
    )
    .returning({
      id: ManagedDatabase.id,
      name: ManagedDatabase.name,
      workspaceId: ManagedDatabase.workspaceId,
    });
  for (const database of stale) {
    await recordDatabaseEvent(db, database, "database.degraded", {
      reason: "agent_silent",
    });
  }
  const provisionBefore = new Date(now.getTime() - PROVISION_TIMEOUT_MS);
  const failed = await db
    .update(ManagedDatabase)
    .set({
      status: "failed",
      statusMessage: "The server never reported in. Delete it and try again.",
    })
    .where(
      and(
        inArray(ManagedDatabase.status, ["provisioning", "restoring"]),
        lt(ManagedDatabase.createdAt, provisionBefore),
        or(
          isNull(ManagedDatabase.lastHeartbeatAt),
          lt(ManagedDatabase.lastHeartbeatAt, staleBefore),
        ),
      ),
    )
    .returning({
      id: ManagedDatabase.id,
      name: ManagedDatabase.name,
      workspaceId: ManagedDatabase.workspaceId,
    });
  for (const database of failed) {
    await recordDatabaseEvent(db, database, "database.failed", {
      reason: "never_reported",
    });
  }
  await expireReveals(db, now);
  return { degraded: stale.length, failed: failed.length };
}

export async function runTestRestores(
  db: DbOrTx,
  deps: DatabaseDeps,
  now: Date,
) {
  await cleanUpTestRestores(db, deps, now);
  const due = await dueDatabases(db, now);
  let started = 0;
  for (const database of due) {
    try {
      const result = await startTestRestore(db, database, deps, now);
      if (result.ok) started += 1;
    } catch (error) {
      console.error(
        `Test restore of database ${database.id} could not start`,
        error,
      );
    }
  }
  return { started };
}

// Deletes old databases after a switch-over, through the operations engine as the system.
export async function deleteReplacedDatabases(db: DbOrTx, now: Date) {
  const due = await db
    .select({
      id: ManagedDatabase.id,
      workspaceId: ManagedDatabase.workspaceId,
    })
    .from(ManagedDatabase)
    .where(
      and(
        eq(ManagedDatabase.status, "stopped"),
        lt(ManagedDatabase.deleteAfter, now),
      ),
    );
  if (due.length === 0) return 0;
  const { runOperation } = await import("~/features/operations/server/service");
  const { getWorkspaceRow } =
    await import("~/features/workspaces/server/service");
  let deleted = 0;
  for (const entry of due) {
    const workspace = await getWorkspaceRow(db, entry.workspaceId);
    if (!workspace) continue;
    const result = await runOperation(db, {
      workspace,
      actor: { type: "system" },
      operation: "database.delete",
      input: { id: entry.id },
    });
    if (result.ok && "execution" in result && result.execution.ok) deleted += 1;
    else
      console.error(
        `Soroi Deploy could not delete replaced database ${entry.id}`,
        result,
      );
  }
  return deleted;
}

// After retention, the backups of a deleted database go. Bucket versioning keeps them a while longer.
export async function purgeExpiredBackups(
  db: DbOrTx,
  now: Date,
  purge?: (input: {
    location: string;
    bucket: string;
    prefix: string;
  }) => Promise<number>,
) {
  const due = await db
    .select()
    .from(ManagedDatabase)
    .where(
      and(
        eq(ManagedDatabase.status, "deleted"),
        lt(ManagedDatabase.backupsExpireAt, now),
        isNull(ManagedDatabase.backupsPurgedAt),
      ),
    )
    .limit(20);
  if (due.length === 0) return 0;
  const run = purge ?? (await defaultPurge());
  for (const database of due) {
    const prefix = `${database.backupRepoPath.replace(/^\//, "")}/`;
    const removed = await run({
      location: database.location,
      bucket: database.backupBucket,
      prefix,
    });
    await db
      .update(ManagedDatabase)
      .set({ backupsPurgedAt: now })
      .where(eq(ManagedDatabase.id, database.id));
    await recordDatabaseEvent(db, database, "database.backups_purged", {
      objects: removed,
    });
  }
  return due.length;
}

async function defaultPurge() {
  const storage = await backupStorageFromEnv();
  const { createS3Client } = await import("~/providers/object-storage/s3");
  return (input: { location: string; bucket: string; prefix: string }) =>
    createS3Client({
      endpoint: endpointUrlFor(storage, input.location),
      region: input.location,
      accessKey: storage.accessKey,
      secretKey: storage.secretKey,
      uriStyle: storage.uriStyle,
    }).deletePrefix(input.bucket, input.prefix);
}

export const databaseJobDeps: DatabaseDeps = defaultCloudDeps;
