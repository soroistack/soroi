import type { EntryData, GroupData } from "~/features/entries/group-data";
import { useState } from "react";
import { ListFilter, matchesText } from "@soroi/ui";
import { ReceiptText } from "lucide-react";
import { EntryRow } from "~/features/entries/components/EntryRow";
import { monthOf } from "~/features/entries/days";

export function EntryList({
  group,
  onOpen,
}: {
  group: GroupData;
  onOpen: (entry: EntryData) => void;
}) {
  const people = new Map(group.people.map((item) => [item.id, item]));
  const youId = group.people.find((item) => item.isYou)?.id ?? null;
  const [query, setQuery] = useState("");
  // The title and the names of the people who paid or owe.
  const shown = group.entries.filter((item) =>
    matchesText(
      query,
      item.title,
      ...item.shares.map((row) => people.get(row.personId)?.name),
    ),
  );
  const months: { month: string; entries: EntryData[] }[] = [];
  for (const item of shown) {
    const month = monthOf(item.day);
    const last = months.at(-1);
    if (last?.month === month) last.entries.push(item);
    else months.push({ month, entries: [item] });
  }

  if (!group.entries.length)
    return (
      <div className="border-line rounded-panel flex flex-col items-center gap-3 border border-dashed px-6 py-14 text-center">
        <ReceiptText className="text-fg-subtle size-8" />
        <p className="text-fg-muted max-w-sm">
          No expenses yet. Add the first one, and Split keeps track of who owes
          whom.
        </p>
      </div>
    );

  return (
    <div className="flex flex-col gap-6">
      <ListFilter
        value={query}
        onChange={setQuery}
        placeholder="Filter expenses"
        className="sm:w-full"
      />
      {shown.length === 0 ? (
        <p className="text-fg-subtle px-1 text-sm">
          No expense matches the filter.
        </p>
      ) : null}
      {months.map(({ month, entries }) => (
        <section key={month} className="flex flex-col gap-2">
          <h2 className="text-fg-subtle text-caption px-1 font-medium">
            {month}
          </h2>
          <ul className="border-line rounded-panel divide-line bg-surface divide-y overflow-hidden border">
            {entries.map((item) => (
              <li key={item.id}>
                <EntryRow
                  entry={item}
                  people={people}
                  currency={group.currency}
                  youId={youId}
                  onOpen={() => onOpen(item)}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
