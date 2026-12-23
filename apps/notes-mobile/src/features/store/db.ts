import type { SQLiteDatabase } from "expo-sqlite";
import type { DocNode } from "~/features/doc/doc";
import type { PagePlan } from "~/features/plan/plan";
import type { LocalPage, SyncStore } from "~/features/sync/sync";
import { randomUUID } from "expo-crypto";
import { openDatabaseSync } from "expo-sqlite";
import { docText, emptyDoc } from "~/features/doc/doc";
import { readPlan } from "~/features/plan/plan";
import { localImageFile } from "~/features/store/images";

// Pages live on the phone first. Soroi sync is optional and works on the same rows.

const MIGRATIONS = [
  `create table page (
    id text primary key,
    title text not null default '',
    doc text not null,
    body text not null default '',
    updated_at text not null,
    share_id text,
    remote_id text unique,
    remote_at text,
    dirty integer not null default 1,
    version integer not null default 0
  );
  create table deleted_page (remote_id text primary key);
  create table upload (local text primary key, remote text not null);`,
  `create table setting (key text primary key, value text not null);`,
  `alter table page add column plan text;`,
];

let db: SQLiteDatabase | null = null;

export function database() {
  if (db) return db;
  db = openDatabaseSync("notes.db");
  db.execSync("pragma journal_mode = wal");
  const version =
    db.getFirstSync<{ user_version: number }>("pragma user_version")
      ?.user_version ?? 0;
  for (const [i, sql] of MIGRATIONS.entries()) {
    if (i < version) continue;
    db.withTransactionSync(() => {
      db!.execSync(sql);
      db!.execSync(`pragma user_version = ${i + 1}`);
    });
  }
  return db;
}

/** A small value kept on this phone, like a choice made once. */
export function getSetting(key: string) {
  return (
    database().getFirstSync<{ value: string }>(
      "select value from setting where key = ?",
      [key],
    )?.value ?? null
  );
}

export function setSetting(key: string, value: string) {
  database().runSync("insert or replace into setting values (?, ?)", [
    key,
    value,
  ]);
}

// ---------- change events ----------

const listeners = new Set<() => void>();

/** Calls `listener` after every change to the pages. Returns the unsubscribe function. */
export function onPagesChange(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function changed() {
  for (const listener of listeners) listener();
}

// ---------- rows ----------

type Row = {
  id: string;
  title: string;
  doc: string;
  updated_at: string;
  share_id: string | null;
  remote_id: string | null;
  remote_at: string | null;
  dirty: number;
  version: number;
  plan: string | null;
};

function planOf(json: string | null) {
  return json ? readPlan(JSON.parse(json)) : null;
}

function fromRow(row: Row): LocalPage {
  return {
    id: row.id,
    title: row.title,
    doc: JSON.parse(row.doc) as DocNode,
    updatedAt: row.updated_at,
    shareId: row.share_id,
    remoteId: row.remote_id,
    remoteAt: row.remote_at,
    dirty: row.dirty === 1,
    version: row.version,
    plan: planOf(row.plan),
  };
}

export type PageSummary = {
  id: string;
  title: string;
  excerpt: string;
  updatedAt: string;
  dirty: boolean;
  plan: PagePlan | null;
};

/** All pages, newest first. Search matches the title and the text. */
export function listPages(query = ""): PageSummary[] {
  const q = `%${query.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const rows = database().getAllSync<{
    id: string;
    title: string;
    body: string;
    updated_at: string;
    dirty: number;
    plan: string | null;
  }>(
    `select id, title, body, updated_at, dirty, plan from page
     where ? = '%%' or title like ? escape '\\' or body like ? escape '\\'
     order by updated_at desc`,
    [q, q, q],
  );
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    excerpt: r.body.split("\n").find((l) => l.trim()) ?? "",
    updatedAt: r.updated_at,
    dirty: r.dirty === 1,
    plan: planOf(r.plan),
  }));
}

export function getPage(id: string): LocalPage | null {
  const row = database().getFirstSync<Row>("select * from page where id = ?", [
    id,
  ]);
  return row ? fromRow(row) : null;
}

/** The titles of all pages, for page links. */
export function pageTitles() {
  const rows = database().getAllSync<{ id: string; title: string }>(
    "select id, title from page",
  );
  return new Map(rows.map((r) => [r.id, r.title]));
}

function bodyOf(doc: DocNode) {
  const titles = pageTitles();
  return docText(doc, (id) => titles.get(id) ?? "");
}

export function createPage(title = ""): LocalPage {
  const page: LocalPage = {
    id: randomUUID(),
    title,
    doc: emptyDoc,
    updatedAt: new Date().toISOString(),
    shareId: null,
    remoteId: null,
    remoteAt: null,
    dirty: true,
    version: 1,
    plan: null,
  };
  insertRow(page);
  changed();
  return page;
}

/** Saves an edit made on this phone. */
export function editPage(
  id: string,
  edit: { title?: string; doc?: DocNode; plan?: PagePlan | null },
) {
  const sets: string[] = [
    "updated_at = ?",
    "dirty = 1",
    "version = version + 1",
  ];
  const params: (string | number | null)[] = [new Date().toISOString()];
  if (edit.title !== undefined) {
    sets.push("title = ?");
    params.push(edit.title);
  }
  if (edit.doc !== undefined) {
    sets.push("doc = ?", "body = ?");
    params.push(JSON.stringify(edit.doc), bodyOf(edit.doc));
  }
  if (edit.plan !== undefined) {
    sets.push("plan = ?");
    params.push(edit.plan ? JSON.stringify(edit.plan) : null);
  }
  database().runSync(`update page set ${sets.join(", ")} where id = ?`, [
    ...params,
    id,
  ]);
  changed();
}

export function deletePage(id: string) {
  const page = getPage(id);
  if (!page) return;
  database().withTransactionSync(() => {
    if (page.remoteId)
      database().runSync("insert or ignore into deleted_page values (?)", [
        page.remoteId,
      ]);
    database().runSync("delete from page where id = ?", [id]);
  });
  changed();
}

function insertRow(page: LocalPage) {
  database().runSync(
    `insert into page (id, title, doc, body, updated_at, share_id, remote_id, remote_at, dirty, version, plan)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      page.id,
      page.title,
      JSON.stringify(page.doc),
      bodyOf(page.doc),
      page.updatedAt,
      page.shareId,
      page.remoteId,
      page.remoteAt,
      page.dirty ? 1 : 0,
      page.version,
      page.plan ? JSON.stringify(page.plan) : null,
    ],
  );
}

/** Detaches every page from Soroi. The pages stay here and go up as new pages to the next account. */
export function disconnectPages() {
  database().withTransactionSync(() => {
    database().runSync(
      "update page set remote_id = null, remote_at = null, share_id = null, dirty = 1",
    );
    database().runSync("delete from deleted_page");
    database().runSync("delete from upload");
  });
  changed();
}

const COLUMNS: Record<string, string> = {
  title: "title",
  updatedAt: "updated_at",
  shareId: "share_id",
  remoteId: "remote_id",
  remoteAt: "remote_at",
  dirty: "dirty",
};

/** The store the sync engine works on. */
export const sqliteStore: SyncStore = {
  pages: async () =>
    database().getAllSync<Row>("select * from page").map(fromRow),
  page: async (id) => getPage(id),
  deleted: async () =>
    database()
      .getAllSync<{ remote_id: string }>("select remote_id from deleted_page")
      .map((r) => r.remote_id),
  addDeleted: async (rid) =>
    void database().runSync("insert or ignore into deleted_page values (?)", [
      rid,
    ]),
  forgetDeleted: async (rid) =>
    void database().runSync("delete from deleted_page where remote_id = ?", [
      rid,
    ]),
  insert: async (page) => {
    insertRow(page);
    changed();
  },
  patch: async (id, fields) => {
    const sets: string[] = [];
    const params: (string | number | null)[] = [];
    for (const [key, value] of Object.entries(fields)) {
      if (key === "doc") {
        sets.push("doc = ?", "body = ?");
        params.push(JSON.stringify(value), bodyOf(value as DocNode));
      } else if (key === "plan") {
        sets.push("plan = ?");
        params.push(value ? JSON.stringify(value) : null);
      } else if (COLUMNS[key]) {
        sets.push(`${COLUMNS[key]} = ?`);
        params.push(
          typeof value === "boolean" ? Number(value) : (value as string | null),
        );
      }
    }
    if (sets.length === 0) return;
    database().runSync(`update page set ${sets.join(", ")} where id = ?`, [
      ...params,
      id,
    ]);
    changed();
  },
  markSaved: async (id, remoteAt, version) =>
    void database().runSync(
      "update page set remote_at = ?, dirty = case when version = ? then 0 else dirty end where id = ?",
      [remoteAt, version, id],
    ),
  drop: async (id) => {
    database().runSync("delete from page where id = ?", [id]);
    changed();
  },
  uploads: async () =>
    new Map(
      database()
        .getAllSync<{ local: string; remote: string }>(
          "select local, remote from upload",
        )
        .map((r) => [r.local, r.remote]),
    ),
  addUpload: async (local, remote) =>
    void database().runSync("insert or replace into upload values (?, ?)", [
      local,
      remote,
    ]),
  imageFile: async (local) => localImageFile(local),
  newId: () => randomUUID(),
};
