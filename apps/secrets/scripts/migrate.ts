import { resolve } from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { auth } from "~/platform/auth";
import { db, pool } from "~/platform/db";

// Auth tables first: the Secrets migrations add foreign keys to auth.users and auth.workspaces.
await auth.migrate();
// Own migrations table: the suite apps share one database.
await migrate(db, {
  migrationsFolder: resolve("drizzle"),
  migrationsTable: "__secrets_migrations",
});
await pool.end();
console.info("Migrated.");
