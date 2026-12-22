import { accountDatabaseRole } from "@soroi/suite/apps";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { checkKeys, keys } from "~/platform/encryption";

// The release command of the image. It migrates only this app's own schema. A missing key stops it, so
// the old version goes on.
const pool = new pg.Pool({
  connectionString: process.env.POSTGRES_URL,
  options: "-c timezone=UTC",
});

async function release() {
  await migrate(drizzle({ client: pool }), {
    migrationsFolder: "drizzle",
    migrationsSchema: "drizzle",
    migrationsTable: "__notes_migrations",
  });
  await checkKeys(pool, keys);
  await grantCalendar();
  await pool.end();
  console.info("Migrated.");
}

// Calendar shows pages with a date and changes their date and task state, nothing else. It adds
// new tasks as empty pages, and deletes an empty task page that becomes an event. It reads the
// task settings to leave backlog tasks off today.
// Notes owns the table, so Notes grants it. It runs on every release, so Calendar's role may come later.
async function grantCalendar() {
  const role = accountDatabaseRole("calendar");
  const found = await pool.query("select 1 from pg_roles where rolname = $1", [
    role,
  ]);
  if (found.rowCount === 0) return;
  const client = await pool.connect();
  try {
    const quoted = client.escapeIdentifier(role);
    await client.query("begin");
    await client.query(`grant usage on schema notes to ${quoted}`);
    await client.query(
      `grant select (id, workspace_id, title, doc, plan, updated_at) on notes.page to ${quoted}`,
    );
    // Calendar leaves backlog tasks off today, by each person's setting.
    await client.query(`grant select on notes.task_setting to ${quoted}`);
    await client.query(
      `grant update (plan, updated_at, updated_by) on notes.page to ${quoted}`,
    );
    await client.query(
      `grant insert (id, workspace_id, title, doc, plan, created_by, updated_by) on notes.page to ${quoted}`,
    );
    await client.query(`grant delete on notes.page to ${quoted}`);
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

release().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
