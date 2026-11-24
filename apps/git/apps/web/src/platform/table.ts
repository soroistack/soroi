import type { BuildColumns } from "drizzle-orm";
import * as pg from "drizzle-orm/pg-core";
import * as sqlite from "drizzle-orm/sqlite-core";
import { dialect } from "~/platform/dialect";

// One schema source for SQLite and Postgres. Each feature's schema calls table() with these column
// types, and table() builds the table of the dialect in use. The types are always SQLite's, so the
// services type-check once. The Postgres tables have the same names, columns and keys.

const sqliteColumns = {
  id: () => sqlite.integer().primaryKey({ autoIncrement: true }),
  integer: () => sqlite.integer(),
  text: sqlite.text,
  boolean: () => sqlite.integer({ mode: "boolean" }),
  timestamp: () => sqlite.integer({ mode: "timestamp_ms" }),
};

// Ids are "by default" identity columns, so the Go import can keep the old ids.
const pgColumns = {
  id: () => pg.integer().primaryKey().generatedByDefaultAsIdentity(),
  integer: () => pg.integer(),
  text: pg.text,
  boolean: () => pg.boolean(),
  timestamp: () => pg.timestamp({ withTimezone: true, precision: 3 }),
};

export type ColumnTypes = typeof sqliteColumns;

type Built<
  TName extends string,
  TColumns extends Record<string, sqlite.SQLiteColumnBuilderBase>,
> = sqlite.SQLiteTableWithColumns<{
  name: TName;
  schema: undefined;
  columns: BuildColumns<TName, TColumns, "sqlite">;
  dialect: "sqlite";
}>;

export function table<
  TName extends string,
  TColumns extends Record<string, sqlite.SQLiteColumnBuilderBase>,
>(
  name: TName,
  columns: (t: ColumnTypes) => TColumns,
  extra?: (
    self: BuildColumns<TName, TColumns, "sqlite">,
  ) => sqlite.SQLiteTableExtraConfigValue[],
): Built<TName, TColumns> {
  if (dialect === "pg") {
    const built = pg.pgTable(
      name,
      columns(pgColumns as unknown as ColumnTypes) as never,
      extra as never,
    );
    return built as unknown as Built<TName, TColumns>;
  }
  return sqlite.sqliteTable(name, columns(sqliteColumns), extra);
}

const pick = <T>(forSqlite: T, forPg: unknown) =>
  (dialect === "pg" ? forPg : forSqlite) as T;

export const index = pick(sqlite.index, pg.index);
export const uniqueIndex = pick(sqlite.uniqueIndex, pg.uniqueIndex);
export const unique = pick(sqlite.unique, pg.unique);
export const primaryKey = pick(sqlite.primaryKey, pg.primaryKey);
