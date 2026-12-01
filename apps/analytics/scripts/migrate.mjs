// Applies the Drizzle migrations in ./drizzle. The container runs it before the server starts.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  options: "-c timezone=UTC",
});
await migrate(drizzle({ client: pool }), {
  migrationsFolder: "./drizzle",
});
await pool.end();
console.log("glance: migrations applied");
