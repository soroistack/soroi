import { randomUUID } from "node:crypto";
import type { Actor } from "~/platform/actor";
import { sql } from "drizzle-orm";
import { runDueJobs } from "~/features/bridges/server/jobs";
import { db } from "~/platform/db";

// A workspace with people for the bridge tests.
export async function testWorkspace(names: string[]) {
  const workspaceId = randomUUID();
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, ${"Bridge test"})`,
  );
  const people: Actor[] = [];
  for (const [index, name] of names.entries()) {
    const userId = randomUUID();
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${userId}, ${`${userId}@soroi.test`}, ${name})`,
    );
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${userId}, ${index ? "member" : "owner"})`,
    );
    people.push({ userId, workspaceId, isAdmin: index === 0 });
  }
  return {
    workspaceId,
    people,
    async clean() {
      await db.execute(
        sql`delete from chat.bridge_bot where workspace_id = ${workspaceId}`,
      );
      await db.execute(
        sql`delete from chat.channel where workspace_id = ${workspaceId}`,
      );
      await db.execute(
        sql`delete from auth.members where workspace_id = ${workspaceId}`,
      );
      await db.execute(
        sql`delete from auth.workspaces where id = ${workspaceId}`,
      );
      for (const { userId } of people)
        await db.execute(sql`delete from auth.users where id = ${userId}`);
    },
  };
}

export async function waitFor<T>(
  check: () =>
    | Promise<T | undefined | null | false>
    | T
    | undefined
    | null
    | false,
): Promise<T> {
  for (let tries = 0; tries < 100; tries++) {
    const value = await check();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
  throw new Error("Timed out.");
}

/** Waits until every queued message went out. */
export async function settle() {
  await waitFor(async () => {
    await runDueJobs(db);
    const { rows } = await db.execute(
      sql`select 1 from chat.bridge_job limit 1`,
    );
    return rows.length === 0;
  });
}
