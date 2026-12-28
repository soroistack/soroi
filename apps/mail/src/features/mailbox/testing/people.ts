import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import { eq, sql } from "drizzle-orm";
import { mailbox } from "~/features/mailbox/server/schema";
import { ownMailboxes } from "~/features/mailbox/server/service";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

/** People with a Soroi account, each with their own mailbox. */
export async function makePeople<Name extends string>(...names: Name[]) {
  const people = new Map<Name, { id: string; email: string }>();
  for (const name of names) {
    const id = randomUUID();
    const user = { id, email: `${id}@soroi.test` };
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${id}, ${user.email}, ${name})`,
    );
    await ownMailboxes(db, user);
    people.set(name, user);
  }
  const user = (name: Name) => people.get(name)!;
  return {
    user,
    /** The first mailbox as it is now, so changes to its row show. */
    box: async (name: Name) => (await ownMailboxes(db, user(name)))[0]!,
    async leave(name: Name) {
      await db.execute(sql`delete from auth.users where id = ${user(name).id}`);
    },
    async remove() {
      for (const { id } of people.values()) {
        await db.delete(mailbox).where(eq(mailbox.userId, id));
        await db.execute(sql`delete from auth.users where id = ${id}`);
      }
      await rm(env.FILES_DIR, { recursive: true, force: true });
      await pool.end();
    },
  };
}
