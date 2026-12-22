import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { checkKeys, keys } from "~/platform/encryption";

// The release command of the image. It migrates only this app's own schema. A missing key stops it, so
// the old version goes on.
const pool = new pg.Pool({
  connectionString: process.env.POSTGRES_URL,
  options: "-c timezone=UTC",
});

async function release() {
  await migrate(drizzle({ client: pool }), {
    migrationsFolder: "drizzle",
    migrationsSchema: "drizzle",
    migrationsTable: "__calendar_migrations",
  });
  await checkKeys(pool, keys);
  await pool.end();
  console.info("Migrated.");
}

release().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
