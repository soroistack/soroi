import type pg from "pg";

export type Migration = { id: number; statements: string[] };

// Runs the migrations of one schema that Account owns, each once, in a transaction.
// Append only. Never edit a migration that has shipped; add a new one.
export async function migrateSchema(
  pool: pg.Pool,
  schema: string,
  migrations: Migration[],
) {
  const client = await pool.connect();
  const table = `${client.escapeIdentifier(schema)}.migrations`;
  try {
    await client.query("begin");
    await client.query(
      `create schema if not exists ${client.escapeIdentifier(schema)}`,
    );
    await client.query(
      `create table if not exists ${table} (id integer primary key, applied_at timestamptz not null default now())`,
    );
    // Two deploys that start at once must not run a migration twice.
    await client.query(`lock table ${table} in exclusive mode`);
    const { rows } = await client.query<{ id: number }>(
      `select coalesce(max(id), 0) as id from ${table}`,
    );
    const applied = rows[0]?.id ?? 0;
    for (const migration of migrations.filter((m) => m.id > applied)) {
      for (const statement of migration.statements)
        await client.query(statement);
      await client.query(`insert into ${table} (id) values ($1)`, [
        migration.id,
      ]);
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}
