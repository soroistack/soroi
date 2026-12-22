import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

// Runs before the server in the image (see Dockerfile). It migrates only the "status" schema.
// The SQLite file migrates itself when the server starts.
const pool = new pg.Pool({
  connectionString: process.env.POSTGRES_URL,
  options: "-c timezone=UTC",
});

async function release() {
  await migrate(drizzle({ client: pool }), {
    migrationsFolder: "drizzle-status",
    migrationsSchema: "drizzle",
    migrationsTable: "__status_migrations",
  });
  await pool.end();
  console.info("Migrated.");
}

release().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
