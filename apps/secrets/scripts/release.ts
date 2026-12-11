import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

// The release command of the image. It migrates only this app's own schema.
const pool = new pg.Pool({
  connectionString: process.env.POSTGRES_URL,
  options: "-c timezone=UTC",
});

async function release() {
  const client = await pool.connect();
  try {
    await client.query("begin");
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
