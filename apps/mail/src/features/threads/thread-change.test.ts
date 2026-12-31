import type { ThreadView } from "~/features/threads/server/service";
import type { ThreadPages } from "~/features/threads/thread-change";
import { expect, it } from "vitest";
import { changed, undoOf, withThreads } from "~/features/threads/thread-change";

const maja = { id: "maja", name: "Maja" };

const thread = (id: string, day: number, more: Partial<ThreadView> = {}) =>
  ({
    id,
    at: new Date(`2026-12-${day}T10:00:00Z`),
    place: "inbox",
    unread: 0,
    labels: [],
    sentTo: [],
    ...more,
  }) as unknown as ThreadView;

const threads = [
  thread("a", 24),
  thread("b", 23, { unread: 2 }),
  thread("c", 22),
];
const inbox: ThreadPages = {
  pages: [{ threads, next: null }],
  pageParams: [null],
};
const ids = (data: ThreadPages) =>
  data.pages.flatMap((page) => page.threads.map((item) => item.id));

it("takes archived threads out of the inbox at once, and undo puts them back in place", () => {
  const picked = [threads[1]!, threads[2]!];
  const change = { place: "archive" } as const;
  const list = { folder: "inbox" } as const;
  const after = withThreads(
    inbox,
    list,
    picked.map((item) => changed(item, change)),
  );
  expect(ids(after)).toEqual(["a"]);
  const [step, ...more] = undoOf(picked, change);
  expect(more).toEqual([]);
  expect(step!.change).toEqual({ place: "inbox" });
  const back = withThreads(
    after,
    list,
    step!.threads.map((item) => changed(item, step!.change)),
  );
  expect(ids(back)).toEqual(["a", "b", "c"]);
});

it("undoes only what the change did", () => {
  const labelled = thread("d", 21, { labels: [maja] });
  expect(undoOf([...threads, labelled], { addLabels: [maja] })).toMatchObject([
    {
      threads: [{ id: "a" }, { id: "b" }, { id: "c" }],
      change: { removeLabels: [maja] },
    },
  ]);
  expect(undoOf(threads, { unread: false })).toMatchObject([
    { threads: [{ id: "b" }], change: { unread: true } },
  ]);
  expect(undoOf(threads, { place: "inbox" })).toEqual([]);
});
