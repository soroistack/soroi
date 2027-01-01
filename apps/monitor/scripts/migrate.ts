import { resolve } from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { auth } from "~/platform/auth";
import { pool, statusDb } from "~/platform/postgres";

// Auth tables first: the test database has no Soroi Account to create them.
await auth.migrate();
await migrate(statusDb, {
  migrationsFolder: resolve("drizzle-status"),
  migrationsSchema: "drizzle",
  migrationsTable: "__status_migrations",
});
await pool.end();
console.info("Migrated.");
