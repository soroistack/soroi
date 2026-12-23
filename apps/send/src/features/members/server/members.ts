import type { DbOrTx } from "~/platform/db";
import { and, eq, sql } from "drizzle-orm";
import { authMember } from "~/features/members/server/auth-tables";

// Read from the table, not from the session API, so MCP calls without a session can use it.
export async function memberRole(
  db: DbOrTx,
  workspaceId: string,
  userId: string,
) {
  const [row] = await db
    .select({ role: authMember.role })
    .from(authMember)
    .where(
      and(
        eq(authMember.workspaceId, workspaceId),
        eq(authMember.userId, userId),
      ),
    );
  return row?.role ?? null;
}

/** The e-mail the person picked for this workspace in Account, else their main one. */
export async function memberEmail(
  db: DbOrTx,
  workspaceId: string,
  userId: string,
) {
  const { rows } = await db.execute<{ email: string }>(
    sql`select coalesce(to_jsonb(m)->>'email', u.email) as email
      from auth.members m join auth.users u on u.id = m.user_id
      where m.workspace_id = ${workspaceId} and m.user_id = ${userId}`,
  );
  return rows[0]!.email;
}

/** False after Account deleted the workspace. Nobody can revoke its keys then, so they stop here. */
export async function workspaceExists(db: DbOrTx, workspaceId: string) {
  const { rows } = await db.execute(
    sql`select 1 from auth.workspaces where id = ${workspaceId}`,
  );
  return rows.length > 0;
}
