import type { ActivityItemData } from "~/features/activity/activity-data";
import type { EntryData } from "~/features/entries/group-data";
import { useState } from "react";
import { Button } from "@soroi/ui";
import { ActivityItem } from "~/features/activity/components/ActivityItem";
import { entryTexts } from "~/features/activity/entry-changes";
import { EntryRow } from "~/features/entries/components/EntryRow";
import {
  expense,
  ferry,
  groceries,
  people,
  sauna,
} from "~/features/landing/demo-trip";

const texts = entryTexts(
  new Map(people.map((item) => [item.id, item.name])),
  "EUR",
);
const persons = new Map(people.map((item) => [item.id, item]));

function logged(
  id: number,
  actorName: string,
  kind: ActivityItemData["kind"],
  text: string,
  changes: string[] = [],
  createdAt = new Date(),
): ActivityItemData {
  return {
    id: String(id),
    groupId: "trip",
    groupName: "Weekend on Hiiumaa",
    actorId: actorName,
    actorName,
    via: null,
    kind,
    entryId: "sauna",
    text,
    changes,
    createdAt,
    isYou: actorName === "Mari Tamm",
  };
}

const version = (amount: number, mari: boolean) =>
  expense(
    "sauna",
    sauna.title,
    amount,
    "liis",
    sauna.day,
    mari ? undefined : ["liis", "jaan", "toomas"],
  );

const ferryBefore = expense("ferry", ferry.title, 6840, "jaan", ferry.day);

const before = [
  logged(
    2,
    "Liis Tamm",
    "entry_added",
    texts.added(sauna),
    [],
    new Date("2026-12-12T19:41:00Z"),
  ),
  logged(
    1,
    "Jaan Tamm",
    "entry_edited",
    texts.edited(ferry),
    texts.changes(ferryBefore, ferry),
    new Date("2026-12-11T17:26:00Z"),
  ),
  logged(
    0,
    "Mari Tamm",
    "entry_added",
    texts.added(groceries),
    [],
    new Date("2026-12-11T16:08:00Z"),
  ),
];

export function LogDemo() {
  const [entry, setEntry] = useState(sauna);
  const [deleted, setDeleted] = useState(false);
  const [log, setLog] = useState(before);
  const raised = entry.amount !== sauna.amount;
  const mari = entry.shares.some(
    (row) => row.personId === "mari" && row.owed > 0,
  );

  function write(
    kind: ActivityItemData["kind"],
    text: string,
    changes?: string[],
  ) {
    setLog((items) => [
      logged(items.length, "Mari Tamm", kind, text, changes),
      ...items,
    ]);
  }

  function edit(next: EntryData) {
    setEntry(next);
    write("entry_edited", texts.edited(next), texts.changes(entry, next));
  }

  return (
    <div className="bg-raised/60 rounded-panel flex flex-col gap-4 p-3 sm:p-6">
      <div className="bg-surface rounded-panel relative overflow-hidden">
        <div inert className="split-entry" data-deleted={deleted || undefined}>
          <EntryRow
            entry={entry}
            people={persons}
            currency="EUR"
            youId="mari"
            onOpen={() => undefined}
          />
        </div>
        {deleted ? (
          <p className="absolute inset-0 flex items-center gap-3 px-4">
            <span className="flex-1">Deleted.</span>
            <Button
              autoFocus
              onClick={() => {
                setDeleted(false);
                write("entry_restored", texts.restored(entry));
              }}
            >
              Undo
            </Button>
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={deleted}
          onClick={() => edit(version(raised ? 5040 : 5640, mari))}
        >
          {raised ? "It was €50.40" : "It was €56.40"}
        </Button>
        <Button
          disabled={deleted}
          onClick={() => edit(version(entry.amount, !mari))}
        >
          {mari ? "Mari was not there" : "Mari was there too"}
        </Button>
        <Button
          variant="ghost"
          disabled={deleted}
          onClick={() => {
            setDeleted(true);
            write("entry_deleted", texts.deleted(entry));
          }}
        >
          Delete
        </Button>
      </div>
      <ul aria-label="Log" className="split-log flex flex-col">
        {log.slice(0, 5).map((item) => (
          <li key={item.id} className="split-logged">
            <ActivityItem item={item} showGroup={false} />
          </li>
        ))}
      </ul>
    </div>
  );
}
