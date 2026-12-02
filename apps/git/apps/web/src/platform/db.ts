import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import type { SQL } from "bun";
import { drizzle as drizzlePg } from "drizzle-orm/bun-sql";
import { drizzle as drizzleSqlite } from "drizzle-orm/bun-sqlite";
import { dialect, isPostgresUrl } from "~/platform/dialect";
import { env } from "~/platform/env";
import { migratePg, migrateSqlite } from "~/platform/migrate";
import { postgresClient } from "~/platform/postgres";
import { schema } from "~/platform/schema";
import { transactionRunner } from "~/platform/transaction";

// SQLite in the data folder is the default. --database-url postgres://... picks Postgres.
// Services use only dialect-neutral Drizzle calls (select, insert, update, delete, .returning()), and
// the types are SQLite's for both dialects (see table.ts). withTransaction is the one place where the
// dialects differ (see transaction.ts).

function openSqlite() {
  const url = env.PLAINGIT_DATABASE_URL;
  if (url && !url.startsWith("sqlite:")) {
    throw new Error(
      `Unknown --database-url ${JSON.stringify(url)}. Use postgres://... or sqlite:<file>.`,
    );
  }
  const dataDir = resolve(env.PLAINGIT_DATA);
  mkdirSync(dataDir, { recursive: true });
  const file = url
    ? url.slice("sqlite:".length)
    : join(dataDir, "plaingit.sqlite");
  const sqlite = new Database(file, { create: true, strict: true });
  // WAL lets the CLI write while the server reads. busy_timeout waits for the other writer.
  sqlite.exec("PRAGMA busy_timeout = 5000");
  sqlite.exec("PRAGMA journal_mode = WAL");
  sqlite.exec("PRAGMA synchronous = NORMAL");
  sqlite.exec("PRAGMA foreign_keys = ON");
  migrateSqlite(sqlite);
  return drizzleSqlite({ client: sqlite, schema, casing: "snake_case" });
}

type SqliteDb = ReturnType<typeof openSqlite>;

// The part of Bun's SQL client that drizzle-orm/bun-sql calls. Every call waits for the migrations
// first, so the module loads without a top-level await.
function afterMigrations(client: SQL, ready: Promise<void>) {
  return {
    unsafe(query: string, params?: unknown[]) {
      const result = () => ready.then(() => client.unsafe(query, params));
      return {
        values: () => ready.then(() => client.unsafe(query, params).values()),
        then: <A, B>(
          onDone?: (rows: unknown) => A | PromiseLike<A>,
          onFail?: (error: unknown) => B | PromiseLike<B>,
        ) => result().then(onDone, onFail),
      };
    },
    begin: <T>(fn: (tx: SQL) => Promise<T>) =>
      ready.then(() => client.begin(fn)),
  };
}

// Bun's own Postgres client, so the compiled binary needs no native module.
// A failed migration stops the process: gitd then exits too and shows the error.
function openPostgres() {
  const url = env.PLAINGIT_DATABASE_URL;
  if (!isPostgresUrl(url))
    throw new Error("The schema is for Postgres, but the URL is not.");
  const client = postgresClient(url, 10);
  const ready = migratePg(client);
  ready.catch((error: unknown) => {
    console.error("plaingit: database migration failed:", error);
    process.exit(1);
  });
  const database = drizzlePg({
    client: afterMigrations(client, ready) as unknown as SQL,
    schema,
    casing: "snake_case",
  });
  return {
    db: database as unknown as SqliteDb,
    close: () => client.close({ timeout: 2 }),
  };
}

const opened =
  dialect === "pg"
    ? openPostgres()
    : { db: openSqlite(), close: () => Promise.resolve() };

export const db: SqliteDb = opened.db;

// Open Postgres connections keep the process alive after the server stops.
export const closeDatabase = opened.close;

export type Db = typeof db;

// Every write that changes more than one row, or one row in two tables, goes through this.
export const withTransaction = transactionRunner(db, dialect);
export { first, run } from "~/platform/transaction";
