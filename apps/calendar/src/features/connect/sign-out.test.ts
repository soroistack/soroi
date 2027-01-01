import { createHash, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { signOutApp } from "~/features/connect/sign-out";
import { db, pool } from "~/platform/db";

const userId = randomUUID();
const workspaceId = randomUUID();
const desktop = `sc_${randomUUID()}`;
const phone = `sc_${randomUUID()}`;

function signOut(token: string) {
  return signOutApp(
    new Request("http://calendar.soroi.localhost/api/connect/sign-out", {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
    }),
  );
}

beforeAll(async () => {
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Sign-out test')`,
  );
  await db.execute(
    sql`insert into auth.users (id, email, name) values (${userId}, ${`${userId}@soroi.test`}, 'Mari')`,
  );
  await db.execute(
    sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${userId}, 'member')`,
  );
  for (const [name, token] of [
    ["Desktop", desktop],
    ["Phone", phone],
  ] as const)
    await db.execute(
      sql`insert into auth.api_tokens (id, user_id, workspace_id, name, prefix, scopes)
        values (${createHash("sha256").update(token).digest("hex")}, ${userId}, ${workspaceId}, ${name}, ${token.slice(0, 9)}, 'calendar')`,
    );
});

afterAll(async () => {
  await db.execute(sql`delete from auth.users where id = ${userId}`);
  await db.execute(sql`delete from auth.workspaces where id = ${workspaceId}`);
  await pool.end();
});

it("deletes only the token of the app that signs out", async () => {
  expect((await signOut(desktop)).status).toBe(200);
  const left = await db.execute(
    sql`select name from auth.api_tokens where user_id = ${userId}`,
  );
  expect(left.rows).toEqual([{ name: "Phone" }]);
  expect((await signOut(desktop)).status).toBe(401);
});
