import { accountDatabaseRole } from "@soroi/suite/apps";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

// The release command of the image. It migrates only this app's own schema.
const pool = new pg.Pool({
  connectionString: process.env.POSTGRES_URL,
  options: "-c timezone=UTC",
});

async function release() {
  await migrate(drizzle({ client: pool }), {
    migrationsFolder: "drizzle",
    migrationsSchema: "drizzle",
    migrationsTable: "__meet_migrations",
  });
  await grantCalendar();
  await pool.end();
  console.info("Migrated.");
}

// Calendar's Place field offers the person's meetings. It only reads them.
// Meet owns the table, so Meet grants it. It runs on every release, so Calendar's role may come later.
async function grantCalendar() {
  const role = accountDatabaseRole("calendar");
  const found = await pool.query("select 1 from pg_roles where rolname = $1", [
    role,
  ]);
  if (found.rowCount === 0) return;
  const client = await pool.connect();
  try {
    const quoted = client.escapeIdentifier(role);
    await client.query(`grant usage on schema meet to ${quoted}`);
    await client.query(
      `grant select (workspace_id, code, title, starts_at, ends_at, last_joined_at, created_at) on meet.meeting to ${quoted}`,
    );
  } finally {
    client.release();
  }
}

release().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
