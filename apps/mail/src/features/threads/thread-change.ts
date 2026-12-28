import type { InfiniteData } from "@tanstack/react-query";
import type { Place } from "~/features/threads/server/schema";
import type {
  Folder,
  LabelView,
  ThreadCursor,
  ThreadView,
} from "~/features/threads/server/service";

export interface ThreadChange {
  place?: Place;
  unread?: boolean;
  addLabels?: LabelView[];
  removeLabels?: LabelView[];
}

export type ThreadPages = InfiniteData<
  { threads: ThreadView[]; next: ThreadCursor | null },
  unknown
>;

/** The thread as it is after the change. */
export function changed(thread: ThreadView, change: ThreadChange): ThreadView {
  const gone = new Set(change.removeLabels?.map((label) => label.id));
  const labels = [
    ...thread.labels,
    ...(change.addLabels ?? []).filter((label) =>
      thread.labels.every((own) => own.id !== label.id),
    ),
  ]
    .filter((label) => !gone.has(label.id))
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    ...thread,
    place: change.place ?? thread.place,
    unread:
      change.unread === undefined
        ? thread.unread
        : change.unread
          ? Math.max(1, thread.unread)
          : 0,
    labels,
  };
}

/** What brings the threads back to how they are now. One change per group, for the undo key. */
export function undoOf(threads: ThreadView[], change: ThreadChange) {
  const steps: { threads: ThreadView[]; change: ThreadChange }[] = [];
  const add = (found: ThreadView[], back: ThreadChange) => {
    if (found.length > 0)
      steps.push({
        threads: found.map((item) => changed(item, change)),
        change: back,
      });
  };
  if (change.place)
    for (const place of ["inbox", "archive", "trash"] as const)
      if (place !== change.place)
        add(
          threads.filter((item) => item.place === place),
          { place },
        );
  if (change.unread !== undefined)
    add(
      threads.filter((item) => item.unread > 0 !== change.unread),
      { unread: !change.unread },
    );
  const has = (item: ThreadView, label: LabelView) =>
    item.labels.some((own) => own.id === label.id);
  for (const label of change.addLabels ?? [])
    add(
      threads.filter((item) => !has(item, label)),
      { removeLabels: [label] },
    );
  for (const label of change.removeLabels ?? [])
    add(
      threads.filter((item) => has(item, label)),
      { addLabels: [label] },
    );
  return steps;
}

function belongs(
  thread: ThreadView,
  list: { folder?: Folder; labelId?: string },
) {
  if (list.labelId)
    return (
      thread.place !== "trash" &&
      thread.labels.some((label) => label.id === list.labelId)
    );
  if (list.folder === "sent")
    return thread.place !== "trash" && thread.sentTo.length > 0;
  return thread.place === list.folder;
}

/** A loaded list with the changed threads in place: moved out, updated, or put back where they were. */
export function withThreads(
  data: ThreadPages,
  list: { folder?: Folder; labelId?: string; query?: string },
  threads: ThreadView[],
): ThreadPages {
  const fresh = new Map(threads.map((item) => [item.id, item]));
  const stays = (item: ThreadView) =>
    list.query ? item.place !== "trash" : belongs(item, list);
  const known = new Set<string>();
  const pages = data.pages.map((page) => ({
    ...page,
    threads: page.threads.flatMap((item) => {
      const next = fresh.get(item.id);
      if (!next) return item;
      known.add(item.id);
      return stays(next) ? next : [];
    }),
  }));
  if (!list.query)
    for (const item of threads) {
      if (known.has(item.id) || !belongs(item, list)) continue;
      const home = pages.findIndex((page, index) => {
        const last = page.threads.at(-1);
        return (
          (last && last.at <= item.at) ||
          (index === pages.length - 1 && !page.next)
        );
      });
      const page = pages[home];
      if (!page) continue;
      const at = page.threads.findIndex((other) => other.at <= item.at);
      page.threads.splice(at < 0 ? page.threads.length : at, 0, item);
    }
  return { ...data, pages };
}
