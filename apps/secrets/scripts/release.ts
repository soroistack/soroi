import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

// The release command of the image. It migrates only this app's own schema.
const pool = new pg.Pool({
  connectionString: process.env.POSTGRES_URL,
  options: "-c timezone=UTC",
});

// One time: the old server-sealed layout (table secrets.secret) is dropped with its data.
// The owner accepted this on 2026-12-06 (no users yet). Runs in the migration's transaction,
// so a failed migration keeps the old schema. Remove after the first end-to-end deploy.
async function dropServerSealedLayout(client: pg.PoolClient) {
  const { rows } = await client.query<{ old: string | null }>(
    "select to_regclass('secrets.secret')::text as old",
  );
  if (!rows[0]?.old) return;
  await client.query("drop schema secrets cascade");
  await client.query("delete from drizzle.__secrets_migrations");
  console.info("Dropped the server-sealed layout.");
}

async function release() {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await dropServerSealedLayout(client);
    await migrate(drizzle({ client }), {
      migrationsFolder: "drizzle",
      migrationsSchema: "drizzle",
      migrationsTable: "__secrets_migrations",
    });
    await client.query("commit");
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  await pool.end();
  console.info("Migrated.");
}

release().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
