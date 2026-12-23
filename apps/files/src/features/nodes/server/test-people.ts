import { randomUUID } from "node:crypto";
import type { Member } from "~/features/nodes/server/service";
import { sql } from "drizzle-orm";
import { db } from "~/platform/db";

// Test-only: a workspace with people in Account's tables, which the test database has.
export async function makeWorkspace(names: string[]) {
  const workspaceId = randomUUID();
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Test')`,
  );
  const people: Member[] = [];
  for (const name of names) {
    const userId = randomUUID();
    await db.execute(sql`
      insert into auth.users (id, email, name) values (${userId}, ${`${name}-${userId}@soroi.test`}, ${name})`);
    await db.execute(sql`
      insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${userId}, 'member')`);
    people.push({ kind: "member", userId, workspaceId });
  }
  return { workspaceId, people };
}

export async function dropWorkspace(workspaceId: string) {
  await db.execute(
    sql`delete from files.node where workspace_id = ${workspaceId}`,
  );
  await db.execute(sql`
    delete from auth.users where id in (select user_id from auth.members where workspace_id = ${workspaceId})`);
  await db.execute(sql`delete from auth.workspaces where id = ${workspaceId}`);
}

export function body(text: string) {
  return new Response(text).body!;
}
