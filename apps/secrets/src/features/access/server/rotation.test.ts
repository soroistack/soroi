import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { rotationItems } from "~/features/access/server/rotation";
import { db, pool } from "~/platform/db";
import {
  activity,
  project,
  projectAccess,
  item,
  rotationDismissal,
} from "~/platform/schema";

const day = (n: number) => new Date(Date.UTC(2026, 0, n));

let workspaceId: string;
let projectId: string;
// Item names are encrypted, so the test keeps them here.
let itemNames: Map<string, string>;
let seq = 0;
const ann = randomUUID();
const ben = randomUUID();

async function addItem(
  name: string,
  createdAt: Date,
  valueChangedAt = createdAt,
) {
  const id = randomUUID();
  itemNames.set(id, name);
  await db.insert(item).values({
    id,
    projectId,
    version: 1,
    keyVersion: 1,
    blob: "x1.test",
    source: "user",
    seq: ++seq,
    createdBy: ann,
    updatedBy: ann,
    createdAt,
    updatedAt: valueChangedAt,
    valueChangedAt,
  });
  return id;
}

async function addGrant(
  userId: string,
  grantedAt: Date,
  revokedAt: Date | null,
) {
  const [row] = await db
    .insert(projectAccess)
    .values({
      projectId,
      userId,
      grantedBy: ann,
      grantedAt,
      revokedAt,
      revokedBy: revokedAt ? ann : null,
    })
    .returning();
  return row!.id;
}

const names = async (
  filter: Partial<Parameters<typeof rotationItems>[1]> = {},
) =>
  (await rotationItems(db, { workspaceId, ...filter }))
    .map((row) => itemNames.get(row.itemId))
    .sort();

beforeEach(async () => {
  const [workspace] = await db
    .execute<{ id: string }>(
      sql`insert into auth.workspaces (name) values ('Rotation test') returning id`,
    )
    .then((result) => result.rows);
  workspaceId = workspace!.id;
  projectId = randomUUID();
  itemNames = new Map();
  await db.insert(project).values({
    id: projectId,
    workspaceId,
    name: "Shop",
    createdBy: ann,
  });
});

afterAll(async () => {
  await db.execute(
    sql`delete from auth.workspaces where name = 'Rotation test'`,
  );
  await pool.end();
});

describe("rotationItems", () => {
  test("lists items that existed and did not change before the revoke", async () => {
    await addItem("old", day(1));
    await addItem("rotated", day(1), day(12));
    await addItem("created later", day(15));
    await addGrant(ben, day(2), day(10));
    expect(await names()).toEqual(["old"]);
  });

  test("an item created before the grant still counts", async () => {
    await addItem("before grant", day(1));
    await addGrant(ben, day(5), day(10));
    expect(await names()).toEqual(["before grant"]);
  });

  test("shows the e-mail the person picked for the workspace", async () => {
    const [cat] = await db
      .execute<{ id: string }>(
        sql`insert into auth.users (email, name) values (${`cat-${workspaceId}@home.test`}, 'Cat') returning id`,
      )
      .then((result) => result.rows);
    await db.execute(
      sql`insert into auth.user_emails (email, user_id) values (${`cat-${workspaceId}@work.test`}, ${cat!.id})`,
    );
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role, email) values (${workspaceId}, ${cat!.id}, 'member', ${`cat-${workspaceId}@work.test`})`,
    );
    await addItem("old", day(1));
    await addGrant(cat!.id, day(2), day(10));
    const rows = await rotationItems(db, { workspaceId });
    await db.execute(sql`delete from auth.users where id = ${cat!.id}`);
    expect(rows.map((row) => row.userEmail)).toEqual([
      `cat-${workspaceId}@work.test`,
    ]);
  });

  test("a kept item drops out, also for earlier revokes", async () => {
    const id = await addItem("token", day(1));
    await addGrant(ben, day(2), day(4));
    const latest = await addGrant(ben, day(6), day(10));
    await db
      .insert(rotationDismissal)
      .values({ accessId: latest, itemId: id, dismissedBy: ann });
    expect(await names()).toEqual([]);
  });

  test("a dismissal for an earlier revoke does not cover a later one", async () => {
    const id = await addItem("token", day(1));
    const earlier = await addGrant(ben, day(2), day(4));
    await addGrant(ben, day(6), day(10));
    await db
      .insert(rotationDismissal)
      .values({ accessId: earlier, itemId: id, dismissedBy: ann });
    expect(await names()).toEqual(["token"]);
  });

  test("a person who has access again needs no rotation", async () => {
    await addItem("token", day(1));
    await addGrant(ben, day(2), day(4));
    await addGrant(ben, day(6), null);
    expect(await names()).toEqual([]);
  });

  test("one row per person and item, from the latest revoke", async () => {
    await addItem("token", day(1));
    await addGrant(ben, day(2), day(4));
    await addGrant(ben, day(6), day(10));
    await addGrant(ann, day(2), day(8));
    const rows = await rotationItems(db, { workspaceId });
    expect(
      rows.map((row) => [row.userId, row.revokedAt.getTime()]),
    ).toEqual([
      [ben, day(10).getTime()],
      [ann, day(8).getTime()],
    ]);
    expect(await names({ userId: ann })).toEqual(["token"]);
    expect(await names({ projectIds: [] })).toEqual([]);
  });

  test("counts how often the person opened the item", async () => {
    const id = await addItem("token", day(1));
    await addGrant(ben, day(2), day(10));
    await db.insert(activity).values(
      ["item.reveal", "item.copy", "item.update"].map((action) => ({
        workspaceId,
        projectId,
        itemId: id,
        actorId: ben,
        action: action as "item.reveal",
        at: day(3),
      })),
    );
    const [row] = await rotationItems(db, { workspaceId });
    expect(row?.opened).toBe(2);
  });
});
