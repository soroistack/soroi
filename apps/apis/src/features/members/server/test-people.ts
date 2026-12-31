import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Actor } from "~/platform/actor";
import { eq, sql } from "drizzle-orm";
import { project } from "~/features/projects/server/schema";
import { UPLOAD_SCOPE } from "~/features/upload-api/scope";
import { db } from "~/platform/db";

/** Test-only: a workspace with an owner in Account's tables. */
export async function makeOwner(): Promise<Actor> {
  const workspaceId = randomUUID();
  const userId = randomUUID();
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Test')`,
  );
  await db.execute(
    sql`insert into auth.users (id, email, name) values (${userId}, ${`${userId}@soroi.test`}, 'Mari')`,
  );
  await db.execute(
    sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${userId}, 'owner')`,
  );
  return { userId, workspaceId, isAdmin: true };
}

/** Test-only: a token like the one Roundtrip gets. */
export async function makeToken(owner: Actor, scope = UPLOAD_SCOPE) {
  const token = `ap_${randomBytes(24).toString("base64url")}`;
  const hash = createHash("sha256").update(token).digest("hex");
  await db.execute(sql`
    insert into auth.api_tokens (id, user_id, workspace_id, name, prefix, scopes)
    values (${hash}, ${owner.userId}, ${owner.workspaceId}, 'Test', ${token.slice(0, 10)}, ${scope})`);
  return token;
}

export async function dropOwner(owner: Actor) {
  await db.delete(project).where(eq(project.workspaceId, owner.workspaceId));
  await db.execute(sql`delete from auth.users where id = ${owner.userId}`);
  await db.execute(
    sql`delete from auth.workspaces where id = ${owner.workspaceId}`,
  );
}
