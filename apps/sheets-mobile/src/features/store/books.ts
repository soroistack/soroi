import type { Workbook } from "~/features/book/model";
import { useSyncExternalStore } from "react";
import { fromStored, newWorkbook, toStored } from "~/features/book/model";
import {
  readJson,
  removeJson,
  wipeAll,
  writeJson,
} from "~/features/store/disk";

// The sheets on this phone. Screens read them from here and every edit goes through `changeBook`,
// so the phone works the same with or without a connection. Sync swaps in server copies with `replaceBooks`.

type Index = { ids: string[]; deleted: string[] };
type State = { books: Workbook[]; deleted: string[] };

let state: State = { books: [], deleted: [] };
const listeners = new Set<() => void>();
const changeListeners = new Set<() => void>();
const unsaved = new Set<string>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function emit(next: State) {
  state = next;
  for (const listener of listeners) listener();
}

function sorted(books: Workbook[]) {
  return [...books].sort((a, b) => b.updated - a.updated);
}

function writeIndex() {
  const index: Index = {
    ids: state.books.map((book) => book.id),
    deleted: state.deleted,
  };
  writeJson("index", index);
}

/** Writes changed sheets to disk. Runs a moment after an edit and when the app goes to the back. */
export function flush() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  for (const id of unsaved) {
    const book = state.books.find((item) => item.id === id);
    if (book) writeJson(`book-${id}`, toStored(book));
    else removeJson(`book-${id}`);
  }
  unsaved.clear();
  writeIndex();
}

function save(ids: string[]) {
  for (const id of ids) unsaved.add(id);
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 250);
}

export function loadBooks() {
  const index = readJson<Index>("index") ?? { ids: [], deleted: [] };
  const books: Workbook[] = [];
  for (const id of index.ids) {
    const stored = readJson<Parameters<typeof fromStored>[0]>(`book-${id}`);
    if (stored) books.push(fromStored(stored));
  }
  emit({ books: sorted(books), deleted: index.deleted });
}

export function currentBooks() {
  return state;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useBooks() {
  return useSyncExternalStore(subscribe, () => state.books);
}

export function useBook(id: string) {
  return useSyncExternalStore(subscribe, () =>
    state.books.find((book) => book.id === id),
  );
}

/** Calls the listener after every edit on the phone. The sync engine uses it to send changes soon. */
export function onLocalChange(listener: () => void) {
  changeListeners.add(listener);
  return () => void changeListeners.delete(listener);
}

function changed() {
  for (const listener of changeListeners) listener();
}

/** Applies an edit. The sheet gets a new revision and waits for the next sync. */
export function changeBook(id: string, edit: (book: Workbook) => Workbook) {
  const old = state.books.find((book) => book.id === id);
  if (!old) return;
  const next = edit(old);
  if (next === old) return;
  const book: Workbook = {
    ...next,
    rev: old.rev + 1,
    updated: Date.now(),
    sync: { ...old.sync, dirty: true },
  };
  emit({
    ...state,
    books: state.books.map((item) => (item.id === id ? book : item)),
  });
  save([id]);
  changed();
}

export function createBook() {
  const book = newWorkbook();
  emit({ ...state, books: [book, ...state.books] });
  save([book.id]);
  changed();
  return book.id;
}

/** Deletes a sheet here. A sheet the server has is deleted there at the next sync. */
export function deleteBook(id: string) {
  const book = state.books.find((item) => item.id === id);
  if (!book) return;
  emit({
    books: state.books.filter((item) => item.id !== id),
    deleted: book.sync.base ? [...state.deleted, id] : state.deleted,
  });
  save([id]);
  changed();
}

/** Puts the result of a sync in place. `touched` are the sheets it changed or removed. */
export function replaceBooks(
  books: Workbook[],
  deleted: string[],
  touched: string[],
) {
  emit({ books: sorted(books), deleted });
  save(touched);
}

/** Signing out deletes the phone's copy. */
export function wipeBooks() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  unsaved.clear();
  wipeAll();
  emit({ books: [], deleted: [] });
}
