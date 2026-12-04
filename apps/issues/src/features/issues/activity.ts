export const eventKinds = [
  "status",
  "priority",
  "assignee",
  "title",
  "label_added",
  "label_removed",
] as const;

export type EventKind = (typeof eventKinds)[number];

// Values are text: a state, member or label id, a priority number, or a title. null means none.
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
    const had = new Set(before.labelIds);
    const has = new Set(next.labelIds);
    for (const id of has) {
      if (!had.has(id))
        changes.push({ kind: "label_added", from: null, to: id });
    }
    for (const id of had) {
      if (!has.has(id))
        changes.push({ kind: "label_removed", from: null, to: id });
    }
  }
  return changes;
}

// A person who changes the same field again within this time edits their last event.
export const MERGE_WINDOW_MS = 60_000;

export interface StoredEvent extends EventChange {
  id: string;
  actorId: string;
  createdAt: Date;
}

export type EventWrite =
  | { action: "insert" }
  | { action: "update"; id: string; to: string | null }
  | { action: "delete"; id: string };

const opposite: Partial<Record<EventKind, EventKind>> = {
  label_added: "label_removed",
  label_removed: "label_added",
};

// Decides how to store a change, given the issue's recent events (newest first).
// Quick back and forth by one person leaves one event, or none when it ends where it began.
export function eventWrite(
  change: EventChange,
  actorId: string,
  recent: StoredEvent[],
  now: Date,
): EventWrite {
  const fresh = recent.filter(
    (e) =>
      e.actorId === actorId &&
      now.getTime() - e.createdAt.getTime() < MERGE_WINDOW_MS,
  );
  const undo = opposite[change.kind];
  if (undo) {
    const match = fresh.find((e) => e.kind === undo && e.to === change.to);
    return match ? { action: "delete", id: match.id } : { action: "insert" };
  }
  const last = fresh.find((e) => e.kind === change.kind);
  if (!last) return { action: "insert" };
  if (last.from === change.to) return { action: "delete", id: last.id };
  return { action: "update", id: last.id, to: change.to };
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
  const names = [...new Set(kinds.map((k) => fieldNames[k]))];
  if (names.length === 1) return `changed ${names[0]}`;
  if (names.length === 2) return `changed ${names[0]} and ${names[1]}`;
  return `changed ${names.slice(0, -1).join(", ")}, and ${names.at(-1)}`;
}
