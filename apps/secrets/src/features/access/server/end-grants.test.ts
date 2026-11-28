import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, expect, test } from "vitest";
import { endGrants } from "~/features/access/server/end-grants";
import { db, pool } from "~/platform/db";
import { activity, project, projectAccess, share } from "~/platform/schema";

afterAll(async () => {
  await db.execute(
    sql`delete from auth.workspaces where name = 'End grants test'`,
  );
  await pool.end();
});

test("a revoke ends the grant and the person's open links, not other people's", async () => {
  const [workspace] = await db
    .execute<{ id: string }>(
      sql`insert into auth.workspaces (name) values ('End grants test') returning id`,
    )
    .then((result) => result.rows);
  const workspaceId = workspace!.id;
  const projectId = randomUUID();
  const ann = randomUUID();
  const ben = randomUUID();
  await db.insert(project).values({
    id: projectId,
    workspaceId,
    name: "Shop",
    wrappedKey: "v1.test",
    createdBy: ann,
  });
  await db.insert(projectAccess).values([
    { projectId, userId: ann, grantedBy: ann },
    { projectId, userId: ben, grantedBy: ann },
  ]);
  const link = (id: string, createdBy: string) => ({
    id,
    workspaceId,
    projectId,
    label: "Stripe",
    createdBy,
    expiresAt: new Date(Date.now() + 3_600_000),
    viewsLeft: 3,
    sealed: "v1.test",
  });
  await db
    .insert(share)
    .values([link("ben-link-123", ben), link("ann-link-123", ann)]);

  const ended = await endGrants(db, {
    workspaceId,
    userId: ben,
    actorId: ann,
    ip: null,
  });

  expect(ended).toHaveLength(1);
  const grants = await db
    .select()
    .from(projectAccess)
    .where(eq(projectAccess.projectId, projectId));
  expect(grants.find((row) => row.userId === ben)?.revokedAt).toBeInstanceOf(
    Date,
  );
  expect(grants.find((row) => row.userId === ann)?.revokedAt).toBeNull();
  const links = await db
    .select()
    .from(share)
    .where(eq(share.projectId, projectId));
  expect(links.find((row) => row.id === "ben-link-123")?.sealed).toBeNull();
  expect(links.find((row) => row.id === "ann-link-123")?.sealed).toBe(
    "v1.test",
  );
  const log = await db
    .select()
    .from(activity)
    .where(eq(activity.workspaceId, workspaceId));
  expect(log.map((row) => [row.action, row.subjectId])).toEqual([
    ["access.revoke", ben],
  ]);
});
