import { resolve } from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { auth } from "~/platform/auth";
import { db, pool } from "~/platform/db";

// The "auth" schema first: Soroi Account owns it, but a fresh test database needs it too.
await auth.migrate();
// Own migrations table: the suite apps share one database.
await migrate(db, {
  migrationsFolder: resolve("drizzle"),
  migrationsSchema: "drizzle",
  migrationsTable: "__translate_migrations",
});
await pool.end();
console.info("Migrated.");
