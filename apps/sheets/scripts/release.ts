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
    migrationsTable: "__sheets_migrations",
  });
  await grantFiles();
  await pool.end();
  console.info("Migrated.");
}

// Soroi Files lists the workspace's spreadsheets as files that open here. It reads titles only.
// Sheets owns the table, so it grants. It runs on every release, so Files' role may come later.
async function grantFiles() {
  const role = accountDatabaseRole("files");
  const found = await pool.query("select 1 from pg_roles where rolname = $1", [
    role,
  ]);
  if (found.rowCount === 0) return;
  const quoted = `"${role}"`;
  await pool.query(`grant usage on schema sheets to ${quoted}`);
  await pool.query(
    `grant select (id, workspace_id, title, updated_at) on sheets.workbook to ${quoted}`,
  );
}

release().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
