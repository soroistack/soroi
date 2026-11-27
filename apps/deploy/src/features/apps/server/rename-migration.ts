// Dokkr was called Orbit. Once an app server's agent finished its own migration
// (agent/src/host/rename-migration.ts), this moves Dokkr's records for that server to the new
// names. It is the only server code for app servers that may name the old ones.
import type { LoadedAppDeps } from "~/features/apps/server/app-deps";
import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray, isNull, like, sql } from "drizzle-orm";
import { DATABASE_ENV_KEYS } from "~/features/app-databases/app-databases";
import { POSTGRES_CONTAINER } from "~/features/app-databases/engine/shared-postgres";
import { queueEnvRestart } from "~/features/apps/server/deployments";
import { readEnv, setEnvValues } from "~/features/apps/server/env-vars";
import {
  App,
  AppEnvVar,
  AppServer,
  Deployment,
} from "~/features/apps/server/schema";

const OLD_IMAGE_REPOSITORY = "orbit/";
// Agents from before the rename check their self-update against this header. Without it they
// never update, so they never migrate. Drop it once no app server reports a protocol below 6.
export const OLD_AGENT_SHA256_HEADER = "x-orbit-agent-sha256";
const OLD_POSTGRES_HOST = "orbit-postgres";

// The agent renamed every orbit/<slug> image to dokkr/<slug>, so rollbacks need the new names.
// Apps get their database host from env, which Dokkr wrote with the old container name. Each
// live app then runs its live image again (no build): a blue/green switch that starts it on
// the new network, with the new env, and on the first such deploy copies its data volume.
export async function finishHostRename(
  db: DbOrTx,
  appServerId: string,
  loaded: Pick<LoadedAppDeps, "box" | "now">,
) {
  // Two polls can arrive together. Only the one that sets renamedAt does the work.
  const [claimed] = await db
    .update(AppServer)
    .set({ renamedAt: loaded.now() })
    .where(and(eq(AppServer.id, appServerId), isNull(AppServer.renamedAt)))
    .returning({ id: AppServer.id });
  if (!claimed) return;
  try {
    await renameRecords(db, appServerId, loaded);
  } catch (error) {
    await db
      .update(AppServer)
      .set({ renamedAt: null })
      .where(eq(AppServer.id, appServerId));
    throw error;
  }
}

async function renameRecords(
  db: DbOrTx,
  appServerId: string,
  loaded: Pick<LoadedAppDeps, "box" | "now">,
) {
  const apps = await db
    .select({ id: App.id })
    .from(App)
    .where(and(eq(App.appServerId, appServerId), isNull(App.deletedAt)));
  const appIds = apps.map((app) => app.id);
  if (appIds.length > 0) {
    await db
      .update(Deployment)
      .set({
        image: sql`'dokkr/' || substr(${Deployment.image}, ${OLD_IMAGE_REPOSITORY.length + 1})`,
      })
      .where(
        and(
          inArray(Deployment.appId, appIds),
          like(Deployment.image, `${OLD_IMAGE_REPOSITORY}%`),
        ),
      );
    const withDatabaseEnv = await db
      .selectDistinct({ appId: AppEnvVar.appId })
      .from(AppEnvVar)
      .where(
        and(
          inArray(AppEnvVar.appId, appIds),
          inArray(AppEnvVar.key, [...DATABASE_ENV_KEYS]),
        ),
      );
    for (const { appId } of withDatabaseEnv) {
      const env = await readEnv(db, appId, loaded.box);
      const changed = Object.fromEntries(
        DATABASE_ENV_KEYS.flatMap((key) => {
          const value = env[key];
          return value?.includes(OLD_POSTGRES_HOST)
            ? [[key, value.replaceAll(OLD_POSTGRES_HOST, POSTGRES_CONTAINER)]]
            : [];
        }),
      );
      await setEnvValues(db, appId, changed, loaded.box);
    }
  }
  for (const appId of appIds) {
    await queueEnvRestart(
      db,
      { appId, userId: null },
      { box: loaded.box, now: loaded.now() },
    );
  }
}
