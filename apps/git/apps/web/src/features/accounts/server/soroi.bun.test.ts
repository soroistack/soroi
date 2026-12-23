import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import type { Database } from "bun:sqlite";
import { SQL } from "bun";
import { eq } from "drizzle-orm";

// Needs PLAINGIT_TEST_DATABASE_URL, a Postgres database the test may fill: Soroi Account's tables live in Postgres.
const pgUrl = process.env.PLAINGIT_TEST_DATABASE_URL ?? "";

const ann = crypto.randomUUID();
const old = crypto.randomUUID();
const bob = crypto.randomUUID();
const eva = crypto.randomUUID();
const workspace = crypto.randomUUID();

describe.skipIf(!pgUrl)("syncSoroiUser", () => {
  const client = new SQL({ url: pgUrl, max: 1 });

  async function load() {
    // The real one reads the files with Vite's import.meta.glob.
    await mock.module("~/platform/migrate", () => ({
      migratePg: () => Promise.resolve(),
      migrateSqlite: (sqlite: Database) => {
        for (const file of readdirSync("drizzle/sqlite").sort())
          if (file.endsWith(".sql"))
            sqlite.exec(readFileSync(`drizzle/sqlite/${file}`, "utf8"));
      },
    }));
    process.env.PLAINGIT_DATABASE_URL = "sqlite::memory:";
    process.env.PLAINGIT_URL = "http://git.soroi.localhost:3000";
    process.env.SOROI_AUTH_DATABASE_URL = pgUrl;
    process.env.SOROI_AUTH_SECRET = "test-secret-test-secret-test-secret";
    const { syncSoroiUser, pickedEmail } =
      await import("~/features/accounts/server/soroi");
    const { namespaces } = await import("~/features/repos/server/schema");
    const { user } = await import("~/features/accounts/server/auth-schema");
    const { db } = await import("~/platform/db");
    return { syncSoroiUser, pickedEmail, namespaces, user, db };
  }

  const emailOf = async (id: string) => {
    const { db, user } = await load();
    const [row] = await db.select().from(user).where(eq(user.id, id));
    return row?.email;
  };
  const setEmail = (id: string, email: string) =>
    client`update auth.users set email = ${email} where id = ${id}::uuid`;

  beforeAll(async () => {
    await client.unsafe(`
      drop schema if exists auth cascade;
      create schema auth;
      create table auth.users (id uuid primary key, email text not null, name text);
      create table auth.workspaces (id uuid primary key, name text not null);
      create table auth.members (workspace_id uuid not null, user_id uuid not null, role text not null, email text);
    `);
    await client`insert into auth.workspaces values (${workspace}::uuid, 'Work')`;
    for (const [id, email] of [
      [ann, "ann@home.test"],
      [old, "ann@work.test"],
      [bob, "bob@work.test"],
    ] as const)
      await join(id, email);
  });
  afterAll(() => client.close());

  const join = async (id: string, email: string) => {
    await client`insert into auth.users values (${id}::uuid, ${email}, null)`;
    await client`insert into auth.members (workspace_id, user_id, role) values (${workspace}::uuid, ${id}::uuid, 'member')`;
  };

  test("commits get the e-mail picked for the workspace", async () => {
    const { syncSoroiUser, pickedEmail, namespaces, db } = await load();
    await syncSoroiUser(bob, 0);
    const [space] = await db
      .select()
      .from(namespaces)
      .where(eq(namespaces.soroiWorkspaceId, workspace));
    const id = space?.id ?? 0;
    expect(await pickedEmail(id, bob)).toBeNull();
    await client`update auth.members set email = 'bob@club.test' where user_id = ${bob}::uuid`;
    expect(await pickedEmail(id, bob)).toBe("bob@club.test");
  });

  test("an address that moves to another account moves here too", async () => {
    const { syncSoroiUser } = await load();
    await syncSoroiUser(ann, 0);
    expect(await emailOf(old)).toBe("ann@work.test");

    await client`delete from auth.members where user_id = ${old}::uuid`;
    await client`delete from auth.users where id = ${old}::uuid`;
    await setEmail(ann, "ann@work.test");
    expect(await syncSoroiUser(ann, 0)).toBe(true);
    expect(await emailOf(ann)).toBe("ann@work.test");

    await setEmail(bob, "ann@work.test");
    await setEmail(ann, "bob@work.test");
    await syncSoroiUser(ann, 0);
    expect([await emailOf(ann), await emailOf(bob)]).toEqual([
      "bob@work.test",
      "ann@work.test",
    ]);

    await setEmail(bob, "bob@home.test");
    await join(eva, "ann@work.test");
    expect(await syncSoroiUser(eva, 0)).toBe(true);
    expect(await emailOf(eva)).toBe("ann@work.test");
  });
});
