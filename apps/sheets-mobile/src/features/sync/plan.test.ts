import type { ServerWorkbook, Workbook } from "~/features/book/model";
import type { Remote } from "~/features/sync/plan";
import { describe, expect, it, vi } from "vitest";
import { cellList, fromServer } from "~/features/book/model";
import { apply, plan } from "~/features/sync/plan";

vi.mock("expo-crypto", () => ({ randomUUID: () => crypto.randomUUID() }));

let clock = 0;
const tick = () =>
  new Date(Date.UTC(2026, 11, 9, 12, 0, ++clock)).toISOString();

/** A server in memory with the same put rule as apps/sheets putWorkbook. */
function memoryServer(start: ServerWorkbook[] = []) {
  const books = new Map(start.map((b) => [b.id, b]));
  const remote: Remote = {
    async list() {
      return [...books.values()].map((b) => ({
        id: b.id,
        updatedAt: b.updatedAt,
      }));
    },
    async get(id) {
      const found = books.get(id);
      if (!found) throw new Error("Sheet not found.");
      return found;
    },
    async put(book, base) {
      const seen = books.get(book.id)?.updatedAt ?? null;
      if (seen !== base) return null;
      const updatedAt = tick();
      books.set(book.id, {
        id: book.id,
        title: book.title,
        shareId: null,
        updatedAt,
        tabs: book.tabs.map((t) => ({ ...t, cells: cellList(t.cells) })),
      });
      return updatedAt;
    },
    async delete(id) {
      books.delete(id);
    },
  };
  return { books, remote };
}

function serverBook(id: string, input: string): ServerWorkbook {
  return {
    id,
    title: id,
    shareId: null,
    updatedAt: tick(),
    tabs: [
      {
        id: `${id}-t`,
        name: "Sheet1",
        colWidths: {},
        cells: [{ row: 0, col: 0, input }],
      },
    ],
  };
}

function edited(book: Workbook, input: string): Workbook {
  const tab = book.tabs[0]!;
  const cells = new Map(tab.cells);
  cells.set(0, { ...cells.get(0)!, input });
  return {
    ...book,
    rev: book.rev + 1,
    sync: { ...book.sync, dirty: true },
    tabs: [{ ...tab, cells }],
  };
}

async function sync(books: Workbook[], deleted: string[], remote: Remote) {
  const { updates, error } = await plan(books, deleted, remote);
  expect(error).toBeNull();
  return apply(books, deleted, updates);
}

describe("whole-sheet sync", () => {
  it("pulls new sheets and pushes the phone's changes", async () => {
    const { books, remote } = memoryServer([serverBook("a", "1")]);
    const first = await sync([], [], remote);
    expect(first.books.map((b) => b.id)).toEqual(["a"]);
    const changed = edited(first.books[0]!, "2");
    const second = await sync([changed], [], remote);
    expect(second.books[0]!.sync.dirty).toBe(false);
    expect(books.get("a")!.tabs[0]!.cells[0]!.input).toBe("2");
  });

  it("takes the server copy when only the server changed", async () => {
    const { books, remote } = memoryServer([serverBook("a", "1")]);
    const [local] = (await sync([], [], remote)).books;
    books.set("a", serverBook("a", "9"));
    const next = await sync([local!], [], remote);
    expect(next.books[0]!.tabs[0]!.cells.get(0)!.input).toBe("9");
  });

  it("keeps both copies when both sides changed", async () => {
    const { books, remote } = memoryServer([serverBook("a", "1")]);
    const [local] = (await sync([], [], remote)).books;
    books.set("a", serverBook("a", "server"));
    const next = await sync([edited(local!, "phone")], [], remote);
    expect(next.conflicts).toBe(1);
    const titles = next.books.map((b) => b.title).sort();
    expect(titles).toEqual(["a", "a (this phone)"]);
    const copy = next.books.find((b) => b.title === "a (this phone)")!;
    expect(copy.tabs[0]!.cells.get(0)!.input).toBe("phone");
    expect(copy.sync).toEqual({ base: null, dirty: true });
    expect(copy.tabs[0]!.id).not.toBe(local!.tabs[0]!.id);
  });

  it("deletes on the server what the phone deleted, and drops what the server deleted", async () => {
    const { books, remote } = memoryServer([
      serverBook("a", "1"),
      serverBook("b", "2"),
    ]);
    const all = (await sync([], [], remote)).books;
    books.delete("b");
    const next = await sync(
      all.filter((b) => b.id !== "a"),
      ["a"],
      remote,
    );
    expect(books.size).toBe(0);
    expect(next.books).toEqual([]);
    expect(next.deleted).toEqual([]);
  });

  it("keeps edits made while the sync ran", async () => {
    const { remote } = memoryServer([serverBook("a", "1")]);
    const [local] = (await sync([], [], remote)).books;
    const sent = edited(local!, "2");
    const { updates } = await plan([sent], [], remote);
    const later = edited(sent, "3");
    const done = apply([later], [], updates);
    expect(done.books[0]!.sync.dirty).toBe(true);
    expect(done.books[0]!.tabs[0]!.cells.get(0)!.input).toBe("3");
  });

  it("reads the server's dates as the server sent them", () => {
    const book = fromServer(serverBook("a", "1"));
    expect(book.sync.base).toMatch(/Z$/);
    expect(book.updated).toBe(Date.parse(book.sync.base!));
  });
});
