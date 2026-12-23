import type { ServerWorkbook, Workbook } from "~/features/book/model";
import { conflictCopy, fromServer, newId } from "~/features/book/model";

// Sync with the Sheets server, one whole sheet at a time, by the same rules as the desktop app
// (soroi-desktop apps/soroi-sheets src/sync.rs):
// - Changed here only: put it on the server.
// - Changed on the server only: take the server copy.
// - Changed on both sides: keep both. The phone's copy becomes a new sheet "… (this phone)".
// - Deleted on one side: delete it on the other, unless the other side changed it.

export type Summary = { id: string; updatedAt: string };

export type Remote = {
  list(): Promise<Summary[]>;
  get(id: string): Promise<ServerWorkbook>;
  /** The new `updatedAt`, or null when the server copy changed since `base`. */
  put(book: Workbook, base: string | null): Promise<string | null>;
  delete(id: string): Promise<void>;
};

export type Update =
  | { kind: "pushed"; id: string; rev: number; base: string }
  | { kind: "pulled"; book: Workbook }
  | { kind: "removed"; id: string; rev: number }
  | { kind: "conflict"; copy: Workbook; server: Workbook; rev: number }
  | { kind: "deletedRemote"; ids: string[] };

/** Talks to the server about a snapshot of the phone's sheets. Stops at the first error and keeps what it did. */
export async function plan(
  books: Workbook[],
  deleted: string[],
  remote: Remote,
): Promise<{ updates: Update[]; error: unknown }> {
  const updates: Update[] = [];
  try {
    await planInto(books, deleted, remote, updates);
    return { updates, error: null };
  } catch (error) {
    return { updates, error };
  }
}

async function push(
  book: Workbook,
  base: string | null,
  remote: Remote,
  out: Update[],
) {
  const saved = await remote.put(book, base);
  if (saved)
    out.push({ kind: "pushed", id: book.id, rev: book.rev, base: saved });
  else
    out.push({
      kind: "conflict",
      copy: conflictCopy(book),
      server: fromServer(await remote.get(book.id)),
      rev: book.rev,
    });
}

async function planInto(
  books: Workbook[],
  deleted: string[],
  remote: Remote,
  out: Update[],
) {
  const list = await remote.list();
  const server = new Map(list.map((item) => [item.id, item.updatedAt]));
  const gone: string[] = [];
  for (const id of deleted) {
    if (server.has(id)) await remote.delete(id);
    gone.push(id);
  }
  if (gone.length) out.push({ kind: "deletedRemote", ids: gone });
  for (const book of books) {
    const seen = server.get(book.id);
    const base = book.sync.base;
    if (base === null) await push(book, null, remote, out);
    else if (seen === undefined) {
      if (book.sync.dirty) await push(book, null, remote, out);
      else out.push({ kind: "removed", id: book.id, rev: book.rev });
    } else {
      const changedThere = !sameTime(base, seen);
      if (changedThere && book.sync.dirty)
        out.push({
          kind: "conflict",
          copy: conflictCopy(book),
          server: fromServer(await remote.get(book.id)),
          rev: book.rev,
        });
      else if (changedThere)
        out.push({
          kind: "pulled",
          book: fromServer(await remote.get(book.id)),
        });
      else if (book.sync.dirty) await push(book, base, remote, out);
    }
  }
  for (const item of list) {
    if (
      !books.some((book) => book.id === item.id) &&
      !deleted.includes(item.id)
    )
      out.push({ kind: "pulled", book: fromServer(await remote.get(item.id)) });
  }
}

function sameTime(a: string, b: string) {
  return a === b || Date.parse(a) === Date.parse(b);
}

export type Applied = {
  books: Workbook[];
  deleted: string[];
  touched: string[];
  conflicts: number;
};

/**
 * Applies a sync's results to the phone's sheets as they are now. A sheet edited since the snapshot
 * keeps its edits and stays dirty, so the next sync handles it.
 */
export function apply(
  current: Workbook[],
  deleted: string[],
  updates: Update[],
): Applied {
  let books = [...current];
  let stillDeleted = deleted;
  const touched: string[] = [];
  let conflicts = 0;
  for (const update of updates) {
    if (update.kind === "pushed") {
      books = books.map((book) =>
        book.id === update.id
          ? {
              ...book,
              sync: { base: update.base, dirty: book.rev !== update.rev },
            }
          : book,
      );
      touched.push(update.id);
    } else if (update.kind === "pulled") {
      const at = books.findIndex((book) => book.id === update.book.id);
      if (at < 0) books.push(update.book);
      else if (!books[at]!.sync.dirty) books[at] = update.book;
      else continue;
      touched.push(update.book.id);
    } else if (update.kind === "removed") {
      const before = books.length;
      books = books.filter(
        (book) => !(book.id === update.id && book.rev === update.rev),
      );
      if (books.length !== before) touched.push(update.id);
    } else if (update.kind === "conflict") {
      const at = books.findIndex((book) => book.id === update.server.id);
      if (at < 0) continue;
      const now = books[at]!;
      // Edits made during the sync go into the copy too.
      const copy =
        now.rev === update.rev
          ? update.copy
          : {
              ...update.copy,
              tabs: now.tabs.map((tab) => ({ ...tab, id: newId() })),
            };
      books[at] = update.server;
      books.push(copy);
      touched.push(copy.id, update.server.id);
      conflicts++;
    } else {
      stillDeleted = stillDeleted.filter((id) => !update.ids.includes(id));
    }
  }
  return { books, deleted: stillDeleted, touched, conflicts };
}
