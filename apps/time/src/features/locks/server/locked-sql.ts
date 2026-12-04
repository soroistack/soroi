import { sql } from "drizzle-orm";

// True when the entry starts in a locked period of its client, or of every client.
// The query must select from "entry" and left join "project" on the entry's project. The names are written
// out because Drizzle drops table names in some selects, and "lock" has columns with the same names.
export function lockedSqlFor() {
  return sql<boolean>`exists (select 1 from time.lock l where l.workspace_id = "entry"."workspace_id" and l.starts_at <= "entry"."started_at" and l.ends_at > "entry"."started_at" and (l.client_id is null or l.client_id = "project"."client_id"))`;
}
