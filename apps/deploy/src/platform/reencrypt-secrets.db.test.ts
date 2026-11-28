import { randomBytes } from "node:crypto";
import type { Db } from "~/platform/db";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { pgTable } from "drizzle-orm/pg-core";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createEncryption } from "~/platform/encryption";
import { reencryptSecrets } from "~/platform/reencrypt-secrets";

const databaseUrl = process.env.TEST_DATABASE_URL;

const key = () => randomBytes(32).toString("base64");

const Vault = pgTable("reencrypt_test_vault", (t) => ({
  id: t.integer().primaryKey(),
  secret: t.text(),
  note: t.text(),
  payload: t.jsonb(),
}));

describe.skipIf(!databaseUrl)("reencryptSecrets (database)", () => {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 2 });
  const db = drizzle({ client: pool, casing: "snake_case" }) as unknown as Db;

  beforeAll(async () => {
    await db.execute(sql`drop table if exists reencrypt_test_vault`);
    await db.execute(
      sql`create table reencrypt_test_vault (id integer primary key, secret text, note text, payload jsonb)`,
    );
  });

  afterAll(async () => {
    await db.execute(sql`drop table if exists reencrypt_test_vault`);
    await pool.end();
  });

  it("moves old-key values in text and jsonb columns to the current key", async () => {
    const v1 = `v1:${key()}`;
    const old = createEncryption([v1]);
    const rotated = createEncryption([`v2:${key()}`, v1]);
    const lookalike = "v1:AAAA:BBBB:CCCC";
    await db.insert(Vault).values([
      {
        id: 1,
        secret: old.encrypt("hetzner-token"),
        note: lookalike,
        payload: {
          env: { API_KEY: old.encrypt("k1") },
          list: [old.encrypt("k2")],
          n: 3,
        },
      },
      {
        id: 2,
        secret: rotated.encrypt("already-new"),
        note: "plain",
        payload: null,
      },
    ]);

    const report = await reencryptSecrets(db, { Vault }, rotated);
    expect(report).toEqual([
      { table: "Vault", column: "secret", rows: 1 },
      { table: "Vault", column: "payload", rows: 1 },
    ]);

    const rows = await db.select().from(Vault).orderBy(Vault.id);
    const [first, second] = rows;
    expect(first?.secret?.startsWith("v2:")).toBe(true);
    expect(rotated.decrypt(first?.secret ?? "")).toBe("hetzner-token");
    // Text that only looks like ciphertext stays as it was.
    expect(first?.note).toBe(lookalike);
    const payload = first?.payload as {
      env: { API_KEY: string };
      list: string[];
      n: number;
    };
    expect(rotated.decrypt(payload.env.API_KEY)).toBe("k1");
    expect(rotated.decrypt(payload.list[0] ?? "")).toBe("k2");
    expect(payload.n).toBe(3);
    expect(rotated.decrypt(second?.secret ?? "")).toBe("already-new");

    // A second run finds nothing left for the retired key.
    expect(await reencryptSecrets(db, { Vault }, rotated)).toEqual([]);
  });
});
