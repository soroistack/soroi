import { auth } from "~/platform/auth";
import { pool } from "~/platform/db";

await auth.migrate();
await pool.end();
console.info("Migrated.");
