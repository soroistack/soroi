import type { SecretBox } from "~/features/databases/server/agent-commands";
import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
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
  const databases =
    ids.length === 0
      ? []
      : await db
          .select({
            instanceId: AppDatabase.instanceId,
            appId: AppDatabase.appId,
          })
          .from(AppDatabase)
          .where(
            and(
              inArray(AppDatabase.instanceId, ids),
              eq(AppDatabase.kind, "app"),
              eq(AppDatabase.status, "ready"),
              isNotNull(AppDatabase.appId),
            ),
          );
  return instances.map((instance) => {
    const appIds = databases.flatMap((row) =>
      row.instanceId === instance.id && row.appId ? [row.appId] : [],
    );
    return { ...instance, appIds, appCount: appIds.length };
  });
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
