import type { Entry, Op } from "~/features/sync/types";
import { randomUUID } from "expo-crypto";
import { addOp } from "~/features/store/db";
import { currentData, refreshData } from "~/features/sync/data";
import { syncSoon } from "~/features/sync/engine";

type OpInput = Op extends infer T
  ? T extends Op
    ? Omit<T, "op">
    : never
  : never;

// Every change goes into the queue first, shows at once, and reaches the server with the next sync.
function queue(op: OpInput) {
  addOp({ ...op, op: randomUUID() } as Op);
  refreshData();
  syncSoon();
}

/** Starts a timer now. A running one stops at the same moment. */
export function startTimer(input: {
  description: string;
  projectId: string | null;
}) {
  queue({
    kind: "start",
    id: randomUUID(),
    at: new Date().toISOString(),
    description: input.description.trim(),
    projectId: input.projectId,
  });
}

export function stopTimer() {
  const running = currentData().running;
  if (!running) return;
  queue({ kind: "stop", id: running.id, at: new Date().toISOString() });
}

export type EntryDraft = {
  description: string;
  projectId: string | null;
  startedAt: string;
  // Null keeps a running timer running.
  endedAt: string | null;
};

/** Adds a finished entry by hand, or changes one. */
export function saveEntry(entry: Entry | null, draft: EntryDraft) {
  if (!entry) {
    queue({
      kind: "create",
      id: randomUUID(),
      description: draft.description.trim(),
      projectId: draft.projectId,
      startedAt: draft.startedAt,
      endedAt: draft.endedAt ?? new Date().toISOString(),
    });
    return;
  }
  queue({
    kind: "update",
    id: entry.id,
    base: entry.updatedAt,
    description: draft.description.trim(),
    projectId: draft.projectId,
    startedAt: draft.startedAt,
    endedAt: draft.endedAt,
  });
}

export function deleteEntry(entry: Entry) {
  queue({ kind: "delete", id: entry.id, base: entry.updatedAt });
}

export function replyToQuestion(questionId: string, body: string) {
  queue({
    kind: "reply",
    id: randomUUID(),
    questionId,
    body: body.trim(),
    at: new Date().toISOString(),
  });
}
