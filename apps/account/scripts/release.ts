import { createAuth, password, pg } from "@soroi/auth";
import { Pool } from "pg";

import { grantAppAccess } from "../src/features/app-access/server/grants";
import { migrateBilling } from "../src/features/billing/server/migrations";
import { migrateKeys } from "../src/features/keys/server/migrations";
import { migrateMcp } from "../src/features/mcp/server/migrations";

// The release command of the image. Account owns the "auth" schema that every Soroi app reads.
const pool = new Pool({
  connectionString: process.env.POSTGRES_URL ?? process.env.DATABASE_URL,
});

async function release() {
  const auth = createAuth({
    url: process.env.BASE_URL ?? "",
    secret: process.env.AUTH_SECRET ?? "",
    db: pg(pool),
    methods: [password({ verifyEmail: true })],
    email: false,
    twoFactor: true,
    workspaces: { roles: ["owner", "admin", "member"] },
  });
  await auth.migrate();
  await migrateMcp(pool);
  await migrateKeys(pool);
  await migrateBilling(pool);
  await grantAppAccess(pool);
  await pool.query(
    `delete from auth.sessions s where not exists (
       select 1 from auth.two_factor t where t.user_id = s.user_id and t.enabled_at is not null)`,
  );
  await pool.end();
  console.info("Migrated.");
}

release().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
