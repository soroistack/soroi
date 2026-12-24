import type { SuiteAppId } from "./apps";
import type { SuiteLink } from "./links";

// The apps a person sees first in the ⌘K switcher and the apps menu. Account stores them in
// auth.users.pinned_apps and changes them on the Profile page.

type Database = {
  query(sql: string, values: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
};

/** The person's pinned apps from Account's database, in their order. Empty until Account's release adds the column. */
export async function readPinnedApps(database: Database, userId: string): Promise<SuiteAppId[]> {
  try {
    // JSON, because the Postgres drivers of the apps read arrays in different ways.
    const { rows } = await database.query(
      "select to_json(pinned_apps) as pinned from auth.users where id = $1::uuid",
      [userId],
    );
    return (rows[0]?.pinned as SuiteAppId[] | null | undefined) ?? [];
  } catch {
    return [];
  }
}

/** Splits app links into the pinned ones and the rest. A person without pins has one full list. */
export function splitPinnedApps(links: SuiteLink[], pinnedApps: SuiteAppId[]) {
  const pinned = pinnedApps.flatMap((id) => links.filter((link) => link.id === id));
  if (pinned.length === 0) return { pinned: links, more: [] };
  return { pinned, more: links.filter((link) => !pinnedApps.includes(link.id)) };
}
