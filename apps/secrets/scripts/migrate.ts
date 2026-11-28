import { resolve } from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { auth } from "~/platform/auth";
import { db, pool } from "~/platform/db";

// Auth tables first: Kura's migrations add foreign keys to auth.users and auth.workspaces.
await auth.migrate();
await migrate(db, { migrationsFolder: resolve("drizzle") });
await pool.end();
console.info("Migrated.");
