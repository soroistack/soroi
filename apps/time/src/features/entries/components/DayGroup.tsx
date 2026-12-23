import type { EntryRow } from "~/features/entries/server/service";
import { formatHours } from "~/features/clock/duration";
import { formatDay } from "~/features/clock/zone";
import { EntryListRow } from "~/features/entries/components/EntryListRow";

export function DayGroup({
  day,
  today,
  entries,
  totalMs,
  now,
  timeZone,
  onOpen,
  onContinue,
}: {
  day: string;
  today: string;
  entries: EntryRow[];
  totalMs: number;
  now: number;
  timeZone: string;
  onOpen: (entry: EntryRow) => void;
  onContinue?: (entry: EntryRow) => void;
}) {
  return (
    <section className="rounded-panel border-line bg-surface overflow-hidden border">
      <header className="border-line bg-raised/30 flex items-center justify-between border-b px-4 py-2">
        <h3 className="text-sm font-medium">
          {day === today ? "Today" : formatDay(day)}
        </h3>
        <span
          suppressHydrationWarning
          className="text-fg-muted font-mono text-sm tabular-nums"
        >
          {formatHours(totalMs)}
        </span>
      </header>
      <ul className="divide-line divide-y">
        {entries.map((entry) => (
          <EntryListRow
            key={entry.id}
            entry={entry}
            now={now}
            timeZone={timeZone}
            onOpen={() => onOpen(entry)}
            onContinue={onContinue ? () => onContinue(entry) : undefined}
          />
        ))}
      </ul>
    </section>
  );
}
