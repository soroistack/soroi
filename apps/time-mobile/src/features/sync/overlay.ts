import type { Entry, Op, OpResult, Thread } from "~/features/sync/types";

const later = (a: string, b: string) =>
  Date.parse(a) >= Date.parse(b) ? a : b;

/**
 * The entries as the phone shows them: the server's last answer with the changes the server has
 * not confirmed yet on top. It follows the server's rules, so the view does not jump after a sync.
 */
export function withOps(entries: Entry[], ops: Op[]): Entry[] {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  for (const op of ops) {
    switch (op.kind) {
      case "start": {
        if (byId.has(op.id)) break;
        const running = [...byId.values()].find((entry) => !entry.endedAt);
        // A timer started elsewhere after this tap keeps running. The tap becomes a finished entry.
        const newer =
          running && Date.parse(running.startedAt) > Date.parse(op.at)
            ? running
            : null;
        if (running && !newer) {
          byId.set(running.id, {
            ...running,
            endedAt: later(op.at, running.startedAt),
            pending: true,
          });
        }
        byId.set(op.id, {
          id: op.id,
          description: op.description,
          projectId: op.projectId,
          startedAt: op.at,
          endedAt: newer ? newer.startedAt : null,
          locked: false,
          updatedAt: null,
          pending: true,
        });
        break;
      }
      case "stop": {
        const entry = byId.get(op.id);
        if (entry && !entry.endedAt) {
          byId.set(op.id, {
            ...entry,
            endedAt: later(op.at, entry.startedAt),
            pending: true,
          });
        }
        break;
      }
      case "create":
        if (byId.has(op.id)) break;
        byId.set(op.id, {
          id: op.id,
          description: op.description,
          projectId: op.projectId,
          startedAt: op.startedAt,
          endedAt: op.endedAt,
          locked: false,
          updatedAt: null,
          pending: true,
        });
        break;
      case "update": {
        const entry = byId.get(op.id);
        if (!entry) break;
        byId.set(op.id, {
          ...entry,
          description: op.description ?? entry.description,
          projectId:
            op.projectId === undefined ? entry.projectId : op.projectId,
          startedAt: op.startedAt ?? entry.startedAt,
          endedAt: op.endedAt === undefined ? entry.endedAt : op.endedAt,
          pending: true,
        });
        break;
      }
      case "delete":
        byId.delete(op.id);
        break;
      case "reply":
        break;
    }
  }
  return [...byId.values()].sort(
    (a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt),
  );
}

/**
 * Moves changes made during a sync onto the version that sync saved. Else the server would take the
 * phone's own earlier change for someone else's and refuse the new one.
 */
export function rebase(
  waiting: Op[],
  sent: Op[],
  results: OpResult[],
  entries: Entry[],
): Op[] {
  const saved = new Set(
    results.filter((result) => result.ok).map((result) => result.op),
  );
  const changed = new Set(
    sent.filter((op) => saved.has(op.op)).map((op) => op.id),
  );
  return waiting.map((op) => {
    if (op.kind !== "update" && op.kind !== "delete") return op;
    if (!op.base || !changed.has(op.id)) return op;
    const entry = entries.find((item) => item.id === op.id);
    return { ...op, base: entry?.updatedAt ?? op.base };
  });
}

/** A question thread with the phone's unsent answers at the end. */
export function threadWithOps(
  thread: Thread,
  ops: Op[],
  userId: string,
): Thread {
  const sent = new Set(thread.messages.map((message) => message.id));
  const pending = ops.flatMap((op) =>
    op.kind === "reply" &&
    op.questionId === thread.question.id &&
    !sent.has(op.id)
      ? [
          {
            id: op.id,
            authorId: userId,
            body: op.body,
            createdAt: op.at,
            pending: true,
          },
        ]
      : [],
  );
  return { ...thread, messages: [...thread.messages, ...pending] };
}
