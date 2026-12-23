import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import { eq, sql } from "drizzle-orm";
import { mailbox } from "~/features/mailbox/server/schema";
import { ensureMailbox } from "~/features/mailbox/server/service";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

/** A workspace with people in it, each with their own mailbox. */
export async function makePeople<Name extends string>(...names: Name[]) {
  const workspaceId = randomUUID();
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Kask ja Tamm')`,
  );
  const people = new Map<Name, string>();
  for (const name of names) {
    const userId = randomUUID();
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${userId}, ${`${userId}@soroi.test`}, ${name})`,
    );
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${userId}, 'member')`,
    );
    await ensureMailbox(db, { workspaceId, userId });
    people.set(name, userId);
  }
  const userId = (name: Name) => people.get(name)!;
  return {
    workspaceId,
    userId,
    /** The mailbox as it is now, so changes to its row show. */
    box: (name: Name) =>
      ensureMailbox(db, { workspaceId, userId: userId(name) }),
    async leave(name: Name) {
      await db.execute(
        sql`delete from auth.members where user_id = ${userId(name)}`,
      );
    },
    async remove() {
      await db.delete(mailbox).where(eq(mailbox.workspaceId, workspaceId));
      await db.execute(
        sql`delete from auth.members where workspace_id = ${workspaceId}`,
      );
      await db.execute(
        sql`delete from auth.workspaces where id = ${workspaceId}`,
      );
      for (const id of people.values())
        await db.execute(sql`delete from auth.users where id = ${id}`);
      await rm(env.FILES_DIR, { recursive: true, force: true });
      await pool.end();
    },
  };
}
