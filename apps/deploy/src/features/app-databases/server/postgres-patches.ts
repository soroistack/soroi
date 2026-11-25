import type { SecretBox } from "~/features/databases/server/agent-commands";
import type { DbOrTx } from "~/platform/db";
import { and, count, eq, inArray } from "drizzle-orm";
import {
  AppDatabase,
  AppPostgres,
} from "~/features/app-databases/server/schema";
import { queueEnsure } from "~/features/app-databases/server/shared-postgres";

// Ready shared Postgres instances, with the version Postgres reports and how many apps use them.
export async function listPostgresForPatching(
  db: DbOrTx,
  workspaceId: string | null,
) {
  const instances = await db
    .select({
      id: AppPostgres.id,
      workspaceId: AppPostgres.workspaceId,
      appServerId: AppPostgres.appServerId,
      serverResourceId: AppPostgres.serverResourceId,
      version: AppPostgres.version,
      serverVersion: AppPostgres.serverVersion,
    })
    .from(AppPostgres)
    .where(
      and(
        eq(AppPostgres.status, "ready"),
        workspaceId ? eq(AppPostgres.workspaceId, workspaceId) : undefined,
      ),
    );
  const ids = instances.map((instance) => instance.id);
  const counts =
    ids.length === 0
      ? []
      : await db
          .select({ instanceId: AppDatabase.instanceId, apps: count() })
          .from(AppDatabase)
          .where(
            and(
              inArray(AppDatabase.instanceId, ids),
              eq(AppDatabase.kind, "app"),
              eq(AppDatabase.status, "ready"),
            ),
          )
          .groupBy(AppDatabase.instanceId);
  const appsOf = new Map(counts.map((row) => [row.instanceId, row.apps]));
  return instances.map((instance) => ({
    ...instance,
    appCount: appsOf.get(instance.id) ?? 0,
  }));
}

// Builds the image on the newest postgres:<major> and restarts Postgres on it. The apps on the
// server lose their connections for a few seconds. False when the instance is not ready.
export async function queuePostgresPatch(
  db: DbOrTx,
  input: { workspaceId: string; instanceId: string; planId?: string },
  box: SecretBox,
) {
  const [instance] = await db
    .select()
    .from(AppPostgres)
    .where(
      and(
        eq(AppPostgres.id, input.instanceId),
        eq(AppPostgres.workspaceId, input.workspaceId),
        eq(AppPostgres.status, "ready"),
      ),
    );
  if (!instance) return false;
  await queueEnsure(db, instance, { box }, input.planId, true);
  return true;
}
