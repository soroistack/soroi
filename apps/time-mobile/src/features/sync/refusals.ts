import type { Entry, Op, OpResult } from "~/features/sync/types";
import { clockOf, dayOf, formatDay } from "~/features/clock/clock";

/**
 * What the server refused or changed, one line per entry. A refused entry leaves the phone, so the
 * line keeps its text and times.
 */
export function refusalsOf(ops: Op[], results: OpResult[], shown: Entry[]) {
  const lines = new Map<string, string>();
  for (const result of results) {
    const reason = result.ok ? result.note : result.error;
    const op = ops.find((item) => item.op === result.op);
    if (!reason || !op || lines.has(op.id)) continue;
    const entry = shown.find((item) => item.id === op.id);
    lines.set(op.id, entry ? `${nameOf(entry)}: ${reason}` : reason);
  }
  return [...lines.values()];
}

function nameOf(entry: Entry) {
  const start = `${formatDay(dayOf(entry.startedAt))} ${clockOf(entry.startedAt)}`;
  const time = entry.endedAt ? `${start} to ${clockOf(entry.endedAt)}` : start;
  return `${entry.description || "No description"}, ${time}`;
}
