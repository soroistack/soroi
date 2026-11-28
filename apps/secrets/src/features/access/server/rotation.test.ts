import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { rotationItems } from "~/features/access/server/rotation";
import { db, pool } from "~/platform/db";
import {
  activity,
  project,
  projectAccess,
  rotationDismissal,
  secret,
} from "~/platform/schema";

const day = (n: number) => new Date(Date.UTC(2026, 0, n));

let workspaceId: string;
let projectId: string;
const ann = randomUUID();
const ben = randomUUID();

async function addSecret(
  name: string,
  createdAt: Date,
  valueChangedAt = createdAt,
) {
  const id = randomUUID();
  await db.insert(secret).values({
    id,
    projectId,
    kind: "login",
    name,
    sealed: "v1.test",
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
    .map((item) => item.secretName)
    .sort();

beforeEach(async () => {
  const [workspace] = await db
    .execute<{ id: string }>(
      sql`insert into auth.workspaces (name) values ('Rotation test') returning id`,
    )
    .then((result) => result.rows);
  workspaceId = workspace!.id;
  projectId = randomUUID();
  await db.insert(project).values({
    id: projectId,
    workspaceId,
    name: "Shop",
    wrappedKey: "v1.test",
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
  test("lists secrets that existed and did not change before the revoke", async () => {
    await addSecret("old", day(1));
    await addSecret("rotated", day(1), day(12));
    await addSecret("created later", day(15));
    await addGrant(ben, day(2), day(10));
    expect(await names()).toEqual(["old"]);
  });

  test("a secret created before the grant still counts", async () => {
    await addSecret("before grant", day(1));
    await addGrant(ben, day(5), day(10));
    expect(await names()).toEqual(["before grant"]);
  });

  test("a dismissed secret drops out, also for earlier revokes", async () => {
    const id = await addSecret("token", day(1));
    await addGrant(ben, day(2), day(4));
    const latest = await addGrant(ben, day(6), day(10));
    await db
      .insert(rotationDismissal)
      .values({ accessId: latest, secretId: id, dismissedBy: ann });
    expect(await names()).toEqual([]);
  });

  test("a dismissal for an earlier revoke does not cover a later one", async () => {
    const id = await addSecret("token", day(1));
    const earlier = await addGrant(ben, day(2), day(4));
    await addGrant(ben, day(6), day(10));
    await db
      .insert(rotationDismissal)
      .values({ accessId: earlier, secretId: id, dismissedBy: ann });
    expect(await names()).toEqual(["token"]);
  });

  test("a person who has access again needs no rotation", async () => {
    await addSecret("token", day(1));
    await addGrant(ben, day(2), day(4));
    await addGrant(ben, day(6), null);
    expect(await names()).toEqual([]);
  });

  test("one row per person and secret, from the latest revoke", async () => {
    await addSecret("token", day(1));
    await addGrant(ben, day(2), day(4));
    await addGrant(ben, day(6), day(10));
    await addGrant(ann, day(2), day(8));
    const items = await rotationItems(db, { workspaceId });
    expect(
      items.map((item) => [item.userId, item.revokedAt.getTime()]),
    ).toEqual([
      [ben, day(10).getTime()],
      [ann, day(8).getTime()],
    ]);
    expect(await names({ userId: ann })).toEqual(["token"]);
    expect(await names({ projectIds: [] })).toEqual([]);
  });

  test("counts how often the person opened the secret", async () => {
    const id = await addSecret("token", day(1));
    await addGrant(ben, day(2), day(10));
    await db.insert(activity).values(
      ["secret.reveal", "secret.copy", "secret.update"].map((action) => ({
        workspaceId,
        projectId,
        secretId: id,
        actorId: ben,
        action: action as "secret.reveal",
        at: day(3),
      })),
    );
    const [item] = await rotationItems(db, { workspaceId });
    expect(item?.opened).toBe(2);
  });
});
