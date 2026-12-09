import type { DbOrTx } from "~/platform/db";
import { appUrl } from "@soroi/suite/urls";
import { sql } from "drizzle-orm";
import { env } from "~/platform/env";

export type LinkedApp = "docs" | "sheets";

export type LinkedFile = {
  app: LinkedApp;
  id: string;
  title: string;
  updatedAt: Date;
  url: string;
};

// Postgres codes for a missing schema, table, column or right: the app is not there yet, or its
// release has not granted Files the titles. Files then shows none of its files.
const NOT_READY = new Set(["42P01", "42703", "3F000", "42501"]);

const SOURCES: Record<
  LinkedApp,
  { table: ReturnType<typeof sql.raw>; path: string; untitled: string }
> = {
  docs: {
    table: sql.raw("docs.document"),
    path: "/d/",
    untitled: "Untitled document",
  },
  sheets: {
    table: sql.raw("sheets.workbook"),
    path: "/s/",
    untitled: "Untitled sheet",
  },
};

async function listFrom(
  db: DbOrTx,
  app: LinkedApp,
  workspaceId: string,
  query: string | null,
) {
  const source = SOURCES[app];
  const filter = query
    ? sql`and lower(title) like ${`%${query.toLowerCase().replace(/[\\%_]/g, (c) => `\\${c}`)}%`}`
    : sql``;
  try {
    const result = await db.execute<{
      id: string;
      title: string;
      updated_at: Date;
    }>(sql`
      select id, title, updated_at from ${source.table}
      where workspace_id = ${workspaceId} ${filter}
      order by updated_at desc limit 500`);
    return result.rows.map((row): LinkedFile => ({
      app,
      id: row.id,
      title: row.title.trim() || source.untitled,
      updatedAt: new Date(row.updated_at),
      url: appUrl(app, env.SOROI_DOMAIN, `${source.path}${row.id}`),
    }));
  } catch (error) {
    // Drizzle wraps the Postgres error, which has the code.
    const cause = (error as { cause?: unknown }).cause ?? error;
    const code = (cause as { code?: string }).code;
    if (code && NOT_READY.has(code)) return [];
    throw error;
  }
}

/** The workspace's Docs documents and Sheets spreadsheets, newest edit first. They open in their app. */
export async function linkedFiles(
  db: DbOrTx,
  workspaceId: string,
  query: string | null = null,
) {
  const [docs, sheets] = await Promise.all([
    listFrom(db, "docs", workspaceId, query),
    listFrom(db, "sheets", workspaceId, query),
  ]);
  return [...docs, ...sheets].sort(
    (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime(),
  );
}
