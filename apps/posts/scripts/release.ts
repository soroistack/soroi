import { accountDatabaseRole } from "@soroi/suite/apps";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

// The release command of the image. It migrates only this app's own schema.
const pool = new pg.Pool({
  connectionString: process.env.POSTGRES_URL,
  options: "-c timezone=UTC",
});

async function release() {
  await migrate(drizzle({ client: pool }), {
    migrationsFolder: "drizzle",
    migrationsSchema: "drizzle",
    migrationsTable: "__posts_migrations",
  });
  await grantAds();
  await pool.end();
  console.info("Migrated.");
}

// Soroi Ads turns a post and one of its copies into an ad. It only reads them.
// Posts owns the tables, so Posts grants them. It runs on every release, so Ads' role may come later.
async function grantAds() {
  const role = accountDatabaseRole("ads");
  const found = await pool.query("select 1 from pg_roles where rolname = $1", [
    role,
  ]);
  if (found.rowCount === 0) return;
  const client = await pool.connect();
  try {
    const quoted = client.escapeIdentifier(role);
    await client.query("begin");
    await client.query(`grant usage on schema posts to ${quoted}`);
    await client.query(
      `grant select (id, workspace_id, title, link, picked_copy_id, updated_at) on posts.post to ${quoted}`,
    );
    await client.query(
      `grant select (id, post_id, headline, body, cta, created_at) on posts.copy to ${quoted}`,
    );
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

release().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
