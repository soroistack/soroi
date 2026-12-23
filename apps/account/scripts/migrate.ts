import { migrateBilling } from "~/features/billing/server/migrations";
import { migrateKeys } from "~/features/keys/server/migrations";
import { migrateMcp } from "~/features/mcp/server/migrations";
import { auth } from "~/platform/auth";
import { pool } from "~/platform/db";

await auth.migrate();
await migrateMcp(pool);
await migrateKeys(pool);
await migrateBilling(pool);
await pool.end();
console.info("Migrated.");
