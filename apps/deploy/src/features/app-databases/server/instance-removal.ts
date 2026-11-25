import type { InstanceRow } from "~/features/app-databases/server/shared-postgres";
import type { SecretBox } from "~/features/databases/server/agent-commands";
import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray, ne, notInArray } from "drizzle-orm";
import { OPEN_RESTORE_STATUSES } from "~/features/app-databases/app-databases";
import {
  AppDatabase,
  AppPostgres,
  AppPostgresRestore,
} from "~/features/app-databases/server/schema";
import { queueHostCommand } from "~/features/apps/server/service";
import { schedulePurges } from "~/features/backup-boxes/server/service";

// Why the instance cannot go yet, or null. `leaving` lists databases whose drop is queued
// right before the removal: the agent runs both in its build lane, the drop first.
export async function instanceRemovalBlocker(
  db: DbOrTx,
  instance: InstanceRow,
  leaving: readonly string[] = [],
) {
  if (instance.status === "removing") return "It is already being removed.";
  const databases = await db
    .select({ name: AppDatabase.name, status: AppDatabase.status })
    .from(AppDatabase)
    .where(
      and(
        eq(AppDatabase.instanceId, instance.id),
        ne(AppDatabase.status, "deleted"),
        leaving.length > 0
          ? notInArray(AppDatabase.id, [...leaving])
          : undefined,
      ),
    );
  if (databases.length > 0) {
    const names = databases.map((row) => `"${row.name}"`).join(", ");
    return databases.every((row) => row.status === "deleting")
      ? `Database ${names} is still being deleted. Try again in a minute.`
      : `It still has ${databases.length === 1 ? "database" : "databases"} ${names}. Remove ${databases.length === 1 ? "it" : "them"} first.`;
  }
  const [restore] = await db
    .select({ id: AppPostgresRestore.id })
    .from(AppPostgresRestore)
    .where(
      and(
        eq(AppPostgresRestore.instanceId, instance.id),
        inArray(AppPostgresRestore.status, [...OPEN_RESTORE_STATUSES]),
      ),
    )
    .limit(1);
  if (restore) return "It has a restored copy. Drop the copy first.";
  return null;
}

// Marks the instance as removing and queues the agent command. The row goes once the agent reports.
export async function queueInstanceRemoval(
  db: DbOrTx,
  instance: InstanceRow,
  box: SecretBox,
  planId?: string,
) {
  await db
    .update(AppPostgres)
    .set({ status: "removing", statusMessage: null })
    .where(eq(AppPostgres.id, instance.id));
  return queueHostCommand(
    db,
    {
      appServerId: instance.appServerId,
      command: { type: "removePostgres", instanceId: instance.id },
      planId,
    },
    box,
  );
}

// The agent's answer to removePostgres. The server's backups stay for their retention, then
// the purge job deletes the backup sub-account (see backup-boxes).
export async function finishInstanceRemoval(
  db: DbOrTx,
  input: {
    instanceId: string;
    appServerId: string;
    ok: boolean;
    error: string | null;
    now: Date;
  },
) {
  const [instance] = await db
    .select()
    .from(AppPostgres)
    .where(
      and(
        eq(AppPostgres.id, input.instanceId),
        eq(AppPostgres.appServerId, input.appServerId),
      ),
    );
  if (!instance) return;
  if (!input.ok) {
    await db
      .update(AppPostgres)
      .set({
        status: "failed",
        statusMessage: (input.error ?? "The removal failed.").slice(0, 1000),
      })
      .where(eq(AppPostgres.id, instance.id));
    return;
  }
  await db.transaction(async (tx) => {
    if (instance.backupAccountId) {
      await schedulePurges(
        tx,
        new Map([[instance.appServerId, input.now]]),
        instance.backupRetentionDays,
      );
    }
    await tx.delete(AppPostgres).where(eq(AppPostgres.id, instance.id));
  });
}
