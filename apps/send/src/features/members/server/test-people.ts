import { randomUUID } from "node:crypto";
import type { Actor } from "~/platform/actor";
import { eq, sql } from "drizzle-orm";
import { domain } from "~/features/domains/server/schema";
import { addDomain, checkDomain } from "~/features/domains/server/service";
import { email } from "~/features/emails/server/schema";
import { createKey } from "~/features/keys/server/service";
import { suppression } from "~/features/suppressions/server/schema";
import { webhook } from "~/features/webhooks/server/schema";
import { db } from "~/platform/db";

/** Test-only: a workspace with an owner in Account's tables, a confirmed domain and a key. */
export async function makeSender() {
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
  const owner: Actor = { userId, workspaceId, isAdmin: true };
  const domainName = `d${workspaceId.slice(0, 8)}.test`;
  const added = await addDomain(db, owner, domainName);
  await checkDomain(db, owner, added.id);
  const { id: keyId, key } = await createKey(db, owner, {
    name: "Shop",
    access: "full",
  });
  return { workspaceId, owner, domainName, keyId, key };
}

export type Sender = Awaited<ReturnType<typeof makeSender>>;

export async function dropSender({ workspaceId, owner }: Sender) {
  for (const table of [webhook, email, suppression, domain])
    await db.delete(table).where(eq(table.workspaceId, workspaceId));
  await db.execute(
    sql`delete from send.api_key where workspace_id = ${workspaceId}`,
  );
  await db.execute(sql`delete from auth.users where id = ${owner.userId}`);
  await db.execute(sql`delete from auth.workspaces where id = ${workspaceId}`);
}
