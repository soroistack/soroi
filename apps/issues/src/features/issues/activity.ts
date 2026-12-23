export const eventKinds = [
  "status",
  "priority",
  "assignee",
  "title",
  "label_added",
  "label_removed",
] as const;

export type EventKind = (typeof eventKinds)[number];

// Values are text: a state or member id, a priority number, or a title. null means none.
// Label events hold their label ids in `to`, joined by commas (labelIds, joinIds).
export interface EventChange {
  kind: EventKind;
  from: string | null;
  to: string | null;
}

export interface IssueFields {
  stateId: string;
  priority: number;
  assigneeId: string | null;
  title: string;
  labelIds: string[];
}

// The events one update makes. Fields left out of `next` did not change.
export function changesOf(
  before: IssueFields,
  next: Partial<IssueFields>,
): EventChange[] {
  const changes: EventChange[] = [];
  if (next.stateId !== undefined && next.stateId !== before.stateId) {
    changes.push({ kind: "status", from: before.stateId, to: next.stateId });
  }
  if (next.priority !== undefined && next.priority !== before.priority) {
    changes.push({
      kind: "priority",
      from: String(before.priority),
      to: String(next.priority),
    });
  }
  if (next.assigneeId !== undefined && next.assigneeId !== before.assigneeId) {
    changes.push({
      kind: "assignee",
      from: before.assigneeId,
      to: next.assigneeId,
    });
  }
  if (next.title !== undefined && next.title !== before.title) {
    changes.push({ kind: "title", from: before.title, to: next.title });
  }
  if (next.labelIds) {
    const added = next.labelIds.filter((id) => !before.labelIds.includes(id));
    const removed = before.labelIds.filter(
      (id) => !next.labelIds?.includes(id),
    );
    if (added.length > 0)
      changes.push({ kind: "label_added", from: null, to: joinIds(added) });
    if (removed.length > 0)
      changes.push({ kind: "label_removed", from: null, to: joinIds(removed) });
  }
  return changes;
}

export const labelIds = (value: string | null) =>
  value ? value.split(",") : [];

const joinIds = (ids: string[]) => [...new Set(ids)].join(",");

// A person who changes the same field again within this time edits their last event.
// Each edit restarts the time, so a burst of changes stays one event.
export const MERGE_WINDOW_MS = 5 * 60_000;

export interface StoredEvent extends EventChange {
  id: string;
  actorId: string;
  createdAt: Date;
}

export type EventWrite =
  | { action: "insert"; change: EventChange }
  | { action: "update"; id: string; to: string | null }
  | { action: "delete"; id: string };

const opposite: Partial<Record<EventKind, EventKind>> = {
  label_added: "label_removed",
  label_removed: "label_added",
};

// Decides how to store a change, given the issue's recent events (newest first).
// Back and forth by one person leaves one event, or none when it ends where it began.
export function eventWrites(
  change: EventChange,
  actorId: string,
  recent: StoredEvent[],
  now: Date,
): EventWrite[] {
  const fresh = recent.filter(
    (e) =>
      e.actorId === actorId &&
      now.getTime() - e.createdAt.getTime() < MERGE_WINDOW_MS,
  );
  const undoKind = opposite[change.kind];
  if (undoKind) return labelWrites(change, undoKind, fresh);
  const last = fresh.find((e) => e.kind === change.kind);
  if (!last) return [{ action: "insert", change }];
  if (last.from === change.to) return [{ action: "delete", id: last.id }];
  return [{ action: "update", id: last.id, to: change.to }];
}

// Adding a label cancels its fresh removal and the other way round. The rest joins the last
// event of the same kind, so "added labels Bug and Feature" stays one line.
function labelWrites(
  change: EventChange,
  undoKind: EventKind,
  fresh: StoredEvent[],
): EventWrite[] {
  const writes: EventWrite[] = [];
  let ids = labelIds(change.to);
  const undo = fresh.find((e) => e.kind === undoKind);
  if (undo) {
    const undone = labelIds(undo.to);
    const left = undone.filter((id) => !ids.includes(id));
    ids = ids.filter((id) => !undone.includes(id));
    if (left.length === 0) writes.push({ action: "delete", id: undo.id });
    else if (left.length < undone.length)
      writes.push({ action: "update", id: undo.id, to: joinIds(left) });
  }
  if (ids.length === 0) return writes;
  const same = fresh.find((e) => e.kind === change.kind);
  if (same) {
    writes.push({
      action: "update",
      id: same.id,
      to: joinIds([...labelIds(same.to), ...ids]),
    });
  } else {
    writes.push({ action: "insert", change: { ...change, to: joinIds(ids) } });
  }
  return writes;
}

export type TimelineItem<E, C> =
  | { type: "event"; event: E }
  | { type: "comment"; comment: C }
  | { type: "hidden"; events: E[] };

// A run of more events than this folds up and keeps its last few in view, like Linear.
export const FOLD_AFTER = 3;
export const KEEP_VISIBLE = 2;

// Puts events and comments in time order and folds long runs of events.
export function timeline<
  E extends { createdAt: Date },
  C extends { createdAt: Date },
>(events: E[], comments: C[]): TimelineItem<E, C>[] {
  const merged = [
    ...events.map((event) => ({ at: event.createdAt, event })),
    ...comments.map((comment) => ({ at: comment.createdAt, comment })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());
  const items: TimelineItem<E, C>[] = [];
  let run: E[] = [];
  const endRun = () => {
    if (run.length > FOLD_AFTER) {
      items.push({ type: "hidden", events: run.slice(0, -KEEP_VISIBLE) });
      run = run.slice(-KEEP_VISIBLE);
    }
    for (const event of run) items.push({ type: "event", event });
    run = [];
  };
  for (const entry of merged) {
    if ("event" in entry) {
      run.push(entry.event);
      continue;
    }
    endRun();
    items.push({ type: "comment", comment: entry.comment });
  }
  endRun();
  return items;
}

const fieldNames: Record<EventKind, string> = {
  status: "status",
  priority: "priority",
  assignee: "assignee",
  title: "title",
  label_added: "labels",
  label_removed: "labels",
};

// "changed status, assignee, and labels" for a folded run of events.
export function foldSummary(kinds: EventKind[]) {
  return `changed ${listText([...new Set(kinds.map((k) => fieldNames[k]))])}`;
}

// "Bug", "Bug and Feature", "Bug, Feature, and Docs".
export function listText(names: string[]) {
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, -1).join(", ")}, and ${names.at(-1)}`;
}
