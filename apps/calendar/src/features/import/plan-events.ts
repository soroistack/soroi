import type { SkippedItem } from "@soroi/ui";
import type { ImportedEvent } from "~/features/import/import-input";
import type { IcsFile } from "~/features/import/read-ics";

// `edited`: someone changed the event here after its import.
export type KnownEvent = { importId: string; edited: boolean };

export type EventPlan = {
  events: ImportedEvent[];
  created: number;
  updated: number;
  skipped: SkippedItem[];
};

export function planEvents(file: IcsFile, known: KnownEvent[]): EventPlan {
  const edited = new Map(known.map((row) => [row.importId, row.edited]));
  const events: ImportedEvent[] = [];
  const kept = new Map<string, string>();
  for (const { uid, fields } of file.events) {
    // A series changed here stays whole: single events of the same series would show its days twice.
    if (edited.get(uid)) kept.set(uid, fields.title);
    else if (edited.get(fields.importId))
      kept.set(fields.importId, fields.title);
    else events.push(fields);
  }
  const updated = events.filter((event) => edited.has(event.importId)).length;
  return {
    events,
    created: events.length - updated,
    updated,
    skipped: [
      ...file.skipped,
      ...[...kept.values()].map((name) => ({
        name,
        reason: "changed here after the last import, so it stays as it is",
      })),
    ],
  };
}
