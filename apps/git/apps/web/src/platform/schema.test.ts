import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { getTableConfig as pgConfig, PgTable } from "drizzle-orm/pg-core";
import {
  getTableConfig as sqliteConfig,
  SQLiteTable,
} from "drizzle-orm/sqlite-core";
import { afterEach, describe, expect, test, vi } from "vitest";

// Both dialects come from one schema source (table.ts). This checks that they really match, and that
// each dialect's migrations know every table.

async function load(dialect: "sqlite" | "pg") {
  vi.resetModules();
  vi.stubEnv("PLAINGIT_SCHEMA_DIALECT", dialect);
  const { schema } = await import("~/platform/schema");
  return Object.values(schema);
}

interface Shape {
  columns: { name: string; notNull: boolean; primary: boolean }[];
  primaryKeys: string[][];
  foreignKeys: string[];
  indexes: string[];
  uniques: string[];
}

function sortedShape(shape: Shape) {
  shape.columns.sort((a, b) => a.name.localeCompare(b.name));
  shape.foreignKeys.sort();
  shape.indexes.sort();
  shape.uniques.sort();
  return shape;
}

function sqliteShapes(tables: unknown[]) {
  const out: Record<string, Shape> = {};
  for (const t of tables) {
    if (!(t instanceof SQLiteTable)) continue;
    const c = sqliteConfig(t);
    out[c.name] = sortedShape({
      columns: c.columns.map((col) => ({
        name: col.name,
        notNull: col.notNull,
        primary: col.primary,
      })),
      primaryKeys: c.primaryKeys.map((pk) => pk.columns.map((x) => x.name)),
      foreignKeys: c.foreignKeys.map((fk) => {
        const r = fk.reference();
        return `${r.columns.map((x) => x.name).join(",")}->${sqliteConfig(r.foreignTable).name}.${r.foreignColumns.map((x) => x.name).join(",")} ${fk.onDelete ?? ""}`;
      }),
      indexes: c.indexes.map(
        (i) => `${i.config.name}${i.config.unique ? " unique" : ""}`,
      ),
      uniques: [
        ...c.uniqueConstraints.map((u) => u.columns.map((x) => x.name).join()),
        ...c.columns.filter((col) => col.isUnique).map((col) => col.name),
      ],
    });
  }
  return out;
}

function pgShapes(tables: unknown[]) {
  const out: Record<string, Shape> = {};
  for (const t of tables) {
    if (!(t instanceof PgTable)) continue;
    const c = pgConfig(t);
    out[c.name] = sortedShape({
      columns: c.columns.map((col) => ({
        name: col.name,
        notNull: col.notNull,
        primary: col.primary,
      })),
      primaryKeys: c.primaryKeys.map((pk) => pk.columns.map((x) => x.name)),
      foreignKeys: c.foreignKeys.map((fk) => {
        const r = fk.reference();
        return `${r.columns.map((x) => x.name).join(",")}->${pgConfig(r.foreignTable).name}.${r.foreignColumns.map((x) => x.name).join(",")} ${fk.onDelete ?? ""}`;
      }),
      indexes: c.indexes.map(
        (i) => `${i.config.name}${i.config.unique ? " unique" : ""}`,
      ),
      uniques: [
        ...c.uniqueConstraints.map((u) => u.columns.map((x) => x.name).join()),
        ...c.columns.filter((col) => col.isUnique).map((col) => col.name),
      ],
    });
  }
  return out;
}

function migrationsText(dialect: "sqlite" | "pg") {
  const dir = join(import.meta.dirname, "../../drizzle", dialect);
  return readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .map((f) => readFileSync(join(dir, f), "utf8"))
    .join("\n");
}

describe("schema", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("SQLite and Postgres have the same tables, columns and keys", async () => {
    const sqlite = sqliteShapes(await load("sqlite"));
    const pg = pgShapes(await load("pg"));
    expect(Object.keys(sqlite).length).toBeGreaterThan(10);
    expect(pg).toEqual(sqlite);
  });

  test("each dialect's migrations create every table", async () => {
    for (const dialect of ["sqlite", "pg"] as const) {
      const tables =
        dialect === "pg"
          ? Object.keys(pgShapes(await load("pg")))
          : Object.keys(sqliteShapes(await load("sqlite")));
      const sql = migrationsText(dialect);
      for (const name of tables)
        expect(sql, `${dialect} ${name}`).toMatch(
          new RegExp(`CREATE TABLE [\`"]${name}[\`"]`),
        );
    }
  });
});
