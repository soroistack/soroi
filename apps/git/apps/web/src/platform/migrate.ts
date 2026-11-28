import type { SQL } from "bun";
import type { Database } from "bun:sqlite";

// The migrations from `pnpm db:generate` are bundled as text, so the compiled binary needs no folder on disk.
const sqliteFiles = import.meta.glob<string>("../../drizzle/sqlite/*.sql", {
  query: "?raw",
  import: "default",
  eager: true,
});
const pgFiles = import.meta.glob<string>("../../drizzle/pg/*.sql", {
  query: "?raw",
  import: "default",
  eager: true,
});

function parse(files: Record<string, string>) {
  return Object.entries(files)
    .map(([path, sql]) => ({
      name: path.slice(path.lastIndexOf("/") + 1, -".sql".length),
      statements: sql
        .split("--> statement-breakpoint")
        .map((statement) => statement.trim())
        .filter(Boolean),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export const sqliteMigrations = parse(sqliteFiles);
export const pgMigrations = parse(pgFiles);

// Applies each migration once, in name order. The server and a CLI call may start at the same time:
// BEGIN IMMEDIATE takes the write lock, and the applied list is read again inside it.
export function migrateSqlite(sqlite: Database) {
  sqlite.exec(
    "CREATE TABLE IF NOT EXISTS __migrations (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)",
  );
  for (const migration of sqliteMigrations) {
    sqlite.exec("BEGIN IMMEDIATE");
    try {
      const done = sqlite
        .query("SELECT 1 FROM __migrations WHERE name = ?")
        .get(migration.name);
      if (!done) {
        for (const statement of migration.statements) sqlite.exec(statement);
        sqlite
          .query("INSERT INTO __migrations (name, applied_at) VALUES (?, ?)")
          .run(migration.name, Date.now());
      }
      sqlite.exec("COMMIT");
    } catch (error) {
      sqlite.exec("ROLLBACK");
      throw new Error(`Migration ${migration.name} failed.`, { cause: error });
    }
  }
}

// An arbitrary key for pg_advisory_xact_lock. It keeps two processes from migrating at once.
const MIGRATION_LOCK = 7_301_001;

// Postgres runs DDL in transactions, so all pending migrations apply in one, or none do.
export async function migratePg(client: SQL) {
  await client.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(${MIGRATION_LOCK})`;
    await tx.unsafe(
      "CREATE TABLE IF NOT EXISTS __migrations (name text PRIMARY KEY, applied_at bigint NOT NULL)",
    );
    const rows: { name: string }[] = await tx`SELECT name FROM __migrations`;
    const done = new Set(rows.map((row) => row.name));
    for (const migration of pgMigrations) {
      if (done.has(migration.name)) continue;
      try {
        for (const statement of migration.statements)
          await tx.unsafe(statement);
      } catch (error) {
        throw new Error(`Migration ${migration.name} failed.`, {
          cause: error,
        });
      }
      await tx`INSERT INTO __migrations (name, applied_at) VALUES (${migration.name}, ${Date.now()})`;
    }
  });
}
