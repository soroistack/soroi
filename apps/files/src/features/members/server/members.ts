import type { DbOrTx } from "~/platform/db";
import { sql } from "drizzle-orm";

export type Member = { id: string; name: string; email: string };

// Read from Account's tables directly: MCP calls have no session for auth.workspaces.members().
export async function workspaceMembers(
  db: DbOrTx,
  workspaceId: string,
): Promise<Member[]> {
  const result = await db.execute<Member>(sql`
    select u.id, coalesce(nullif(to_jsonb(m)->>'name', ''), nullif(u.name, ''), to_jsonb(m)->>'email', u.email) as name,
      coalesce(to_jsonb(m)->>'email', u.email) as email
    from auth.members m join auth.users u on u.id = m.user_id
    where m.workspace_id = ${workspaceId}
    order by lower(coalesce(nullif(to_jsonb(m)->>'name', ''), nullif(u.name, ''), u.email))`);
  return result.rows;
}

export async function isMember(
  db: DbOrTx,
  workspaceId: string,
  userId: string,
) {
  const result = await db.execute(sql`
    select 1 from auth.members where workspace_id = ${workspaceId} and user_id = ${userId}`);
  return result.rows.length > 0;
}

/** Display names by user id, for owner columns. */
export async function namesOf(db: DbOrTx, ids: string[]) {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map<string, string>();
  const result = await db.execute<{ id: string; name: string }>(sql`
    select id, coalesce(nullif(name, ''), email) as name from auth.users
    where id in (${sql.join(
      unique.map((id) => sql`${id}`),
      sql`, `,
    )})`);
  return new Map(result.rows.map((row) => [row.id, row.name]));
}
