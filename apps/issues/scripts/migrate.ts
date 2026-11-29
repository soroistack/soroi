import { resolve } from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { auth } from "~/features/accounts/server/auth";
import { db, pool } from "~/platform/db";

// Auth tables first: the test database has no Soroi Account to create them.
await auth.migrate();
await migrate(db, {
  migrationsFolder: resolve("drizzle"),
  migrationsSchema: "drizzle",
  migrationsTable: "__issues_migrations",
});
await pool.end();
console.info("Migrated.");
