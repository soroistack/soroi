import { migrateMcp } from "~/features/mcp/server/migrations";
import { auth } from "~/platform/auth";
import { pool } from "~/platform/db";

await auth.migrate();
await migrateMcp(pool);
await pool.end();
console.info("Migrated.");
