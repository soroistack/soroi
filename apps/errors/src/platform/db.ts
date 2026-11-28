import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { env } from "~/platform/env";
import { schema } from "~/platform/schema";

mkdirSync(dirname(env.DATABASE_PATH), { recursive: true });

export const sqlite = new Database(env.DATABASE_PATH);
// WAL lets the inbox read while ingest writes.
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");

export const db = drizzle({ client: sqlite, schema, casing: "snake_case" });

// One binary, one data folder: the app migrates its own SQLite file on start.
migrate(db, { migrationsFolder: resolve("drizzle") });

export type Db = typeof db;
export type DbOrTx = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];
