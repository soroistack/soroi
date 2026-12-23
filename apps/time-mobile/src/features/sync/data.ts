import type {
  Entry,
  Person,
  PhoneState,
  Project,
  QuestionSummary,
  Recent,
} from "~/features/sync/types";
import { useSyncExternalStore } from "react";
import { getValue, loadEntries, pendingOps } from "~/features/store/db";
import { withOps } from "~/features/sync/overlay";

export type Status = {
  syncing: boolean;
  // False after a sync failed for lack of a network. Null before the first try.
  online: boolean | null;
  lastSync: string | null;
  // The server refused a change. Shown once, until the person closes it.
  problem: string | null;
};

export type Data = {
  entries: Entry[];
  running: Entry | null;
  projects: Project[];
  recent: Recent[];
  questions: QuestionSummary[];
  people: Person[];
  user: PhoneState["user"] | null;
  isAdmin: boolean;
  // The weeks the phone has from the server, as local days. Null before the first sync.
  range: PhoneState["range"] | null;
  pending: number;
  unread: number;
  status: Status;
};

export type Meta = Omit<PhoneState, "entries">;

const empty: Data = {
  entries: [],
  running: null,
  projects: [],
  recent: [],
  questions: [],
  people: [],
  user: null,
  isAdmin: false,
  range: null,
  pending: 0,
  unread: 0,
  status: { syncing: false, online: null, lastSync: null, problem: null },
};

let data = empty;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

/** Reads the phone's copy again after a change. */
export function refreshData() {
  const meta = getValue<Meta>("meta");
  const ops = pendingOps();
  const entries = withOps(loadEntries(), ops);
  data = {
    ...data,
    entries,
    running: entries.find((entry) => !entry.endedAt) ?? null,
    projects: meta?.projects ?? [],
    recent: meta?.recent ?? [],
    questions: meta?.questions ?? [],
    people: meta?.people ?? [],
    user: meta?.user ?? null,
    isAdmin: meta?.isAdmin ?? false,
    range: meta?.range ?? null,
    pending: ops.length,
    unread: meta?.questions.filter((item) => item.unread).length ?? 0,
  };
  emit();
}

export function setStatus(next: Partial<Status>) {
  data = { ...data, status: { ...data.status, ...next } };
  emit();
}

export function currentData() {
  return data;
}

export function resetData() {
  data = empty;
  emit();
}

export function onDataChange(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useData() {
  return useSyncExternalStore(onDataChange, () => data);
}
