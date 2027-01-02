import { resolve } from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { auth } from "~/platform/auth";
import { db, pool } from "~/platform/db";

await auth.migrate();
await migrate(db, {
  migrationsFolder: resolve("drizzle"),
  migrationsSchema: "drizzle",
  migrationsTable: "__newsletters_migrations",
});
await pool.end();
console.info("Migrated.");
