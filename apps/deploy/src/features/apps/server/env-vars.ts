import type { SecretBox } from "~/features/databases/server/agent-commands";
import type { DbOrTx } from "~/platform/db";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { AppEnvVar } from "~/features/apps/server/schema";

// Keys only. Values never leave Dokkr except to the app's own server.
export async function listEnvKeys(db: DbOrTx, appId: string) {
  const rows = await db
    .select({ key: AppEnvVar.key, updatedAt: AppEnvVar.updatedAt })
    .from(AppEnvVar)
    .where(eq(AppEnvVar.appId, appId))
    .orderBy(asc(AppEnvVar.key));
  return rows.map((row) => ({
    key: row.key,
    valueSet: true as const,
    updatedAt: row.updatedAt,
  }));
}

// For the deploy command only. The command queue encrypts the result again.
export async function readEnv(db: DbOrTx, appId: string, box: SecretBox) {
  const rows = await db
    .select({ key: AppEnvVar.key, encryptedValue: AppEnvVar.encryptedValue })
    .from(AppEnvVar)
    .where(eq(AppEnvVar.appId, appId));
  return Object.fromEntries(
    rows.map((row): [string, string] => [
      row.key,
      box.decrypt(row.encryptedValue),
    ]),
  );
}

export async function setEnvValues(
  db: DbOrTx,
  appId: string,
  values: Record<string, string>,
  box: SecretBox,
) {
  const entries = Object.entries(values);
  if (entries.length === 0) return;
  await db
    .insert(AppEnvVar)
    .values(
      entries.map(([key, value]) => ({
        appId,
        key,
        encryptedValue: box.encrypt(value),
      })),
    )
    .onConflictDoUpdate({
      target: [AppEnvVar.appId, AppEnvVar.key],
      set: {
        encryptedValue: sql`excluded.encrypted_value`,
        updatedAt: new Date(),
      },
    });
}

export async function unsetEnvKeys(db: DbOrTx, appId: string, keys: string[]) {
  if (keys.length === 0) return;
  await db
    .delete(AppEnvVar)
    .where(and(eq(AppEnvVar.appId, appId), inArray(AppEnvVar.key, keys)));
}

export async function countEnvVars(db: DbOrTx, appId: string) {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(AppEnvVar)
    .where(eq(AppEnvVar.appId, appId));
  return row?.count ?? 0;
}
