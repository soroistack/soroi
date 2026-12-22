import type { SQLiteDatabase } from "expo-sqlite";
import type { Entry, Op, OpResult } from "~/features/sync/types";
import { openDatabaseSync } from "expo-sqlite";
import { rebase } from "~/features/sync/overlay";

// The phone keeps the server's last answer and the changes it has not sent yet. The screens show
// both together (`features/sync/overlay.ts`), so the app works the same without a network.

const MIGRATIONS = [
  `create table entry (
    id text primary key,
    started_at text not null,
    running integer not null,
    body text not null
  );
  create table pending_op (
    seq integer primary key autoincrement,
    id text not null unique,
    body text not null
  );
  create table kv (key text primary key, value text not null);`,
];

let db: SQLiteDatabase | null = null;

export function database() {
  if (db) return db;
  db = openDatabaseSync("time.db");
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

export function getValue<T>(key: string): T | null {
  const row = database().getFirstSync<{ value: string }>(
    "select value from kv where key = ?",
    [key],
  );
  return row ? (JSON.parse(row.value) as T) : null;
}

export function setValue(key: string, value: unknown) {
  database().runSync("insert or replace into kv values (?, ?)", [
    key,
    JSON.stringify(value),
  ]);
}

export function loadEntries(): Entry[] {
  return database()
    .getAllSync<{ body: string }>("select body from entry")
    .map((row) => JSON.parse(row.body) as Entry);
}

/**
 * Takes the server's answer in one step, so an app closed halfway never loses a timer. Its entries
 * of a range replace the phone's copy. The running timer is always in the answer, so the old one
 * goes too. Entries of older weeks stay for the week view.
 */
export function saveAnswer({
  sent,
  results,
  from,
  to,
  entries,
  meta,
}: {
  sent: Op[];
  results: OpResult[];
  from: string;
  to: string;
  entries: Entry[];
  meta: unknown;
}) {
  const d = database();
  d.withTransactionSync(() => {
    for (const { op } of results) {
      d.runSync("delete from pending_op where id = ?", [op]);
    }
    for (const op of rebase(pendingOps(), sent, results, entries)) {
      d.runSync("update pending_op set body = ? where id = ?", [
        JSON.stringify(op),
        op.op,
      ]);
    }
    d.runSync(
      "delete from entry where (started_at >= ? and started_at < ?) or running = 1",
      [from, to],
    );
    for (const entry of entries) {
      d.runSync("insert or replace into entry values (?, ?, ?, ?)", [
        entry.id,
        entry.startedAt,
        entry.endedAt ? 0 : 1,
        JSON.stringify(entry),
      ]);
    }
    setValue("meta", meta);
  });
}

export function pendingOps(): Op[] {
  return database()
    .getAllSync<{ body: string }>("select body from pending_op order by seq")
    .map((row) => JSON.parse(row.body) as Op);
}

export function addOp(op: Op) {
  database().runSync("insert into pending_op (id, body) values (?, ?)", [
    op.op,
    JSON.stringify(op),
  ]);
}

/** Signing out leaves nothing of the account on the phone. */
export function wipe() {
  database().execSync(
    "delete from entry; delete from pending_op; delete from kv;",
  );
}

/** Ended access removes the copy of the hours. Unsent changes wait for the same account to sign in again. */
export function wipeCopy() {
  database().execSync(
    "delete from entry; delete from kv where key <> 'owner';",
  );
}
