import type { SuiteAppId } from "./apps";

type Database = {
  query(sql: string, values: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
};

export async function readFirstOpen(database: Database, userId: string, app: SuiteAppId): Promise<boolean> {
  try {
    const { rows } = await database.query(
      "select not ($2::text = any(coalesce(opened_apps, '{}'))) as first from auth.users where id = $1::uuid",
      [userId, app],
    );
    return rows[0]?.first === true;
  } catch {
    return false;
  }
}

export async function markAppOpened(database: Database, userId: string, app: SuiteAppId) {
  await database.query(
    `update auth.users set opened_apps = array_append(coalesce(opened_apps, '{}'), $2::text)
     where id = $1::uuid and not ($2::text = any(coalesce(opened_apps, '{}')))`,
    [userId, app],
  );
}
