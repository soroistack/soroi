import type { EntryData, PersonData } from "~/features/entries/group-data";
import { ArrowRightLeft, ReceiptText } from "lucide-react";
import { shortDay } from "~/features/entries/days";
import { formatMoney } from "~/features/money/amount";

export function EntryRow({
  entry,
  people,
  currency,
  youId,
  onOpen,
}: {
  entry: EntryData;
  people: Map<string, PersonData>;
  currency: string;
  youId: string | null;
  onOpen: () => void;
}) {
  const money = (minor: number) => formatMoney(minor, currency);
  const label = (id: string) =>
    id === youId ? "You" : (people.get(id)?.name ?? "Someone");
  const payers = entry.shares.filter((row) => row.paid > 0);
  const mine = entry.shares.find((row) => row.personId === youId);
  const lent = mine ? mine.paid - mine.owed : 0;
  const payment = entry.kind === "payment";
  const receiver = entry.shares.find((row) => row.owed > 0);

  const who = payment
    ? `${label(payers[0]?.personId ?? "")} paid ${receiver ? label(receiver.personId).replace(/^You$/, "you") : "someone"}`
    : payers.length === 1
      ? `${label(payers[0]!.personId)} paid ${money(entry.amount)}`
      : `${payers.length} people paid ${money(entry.amount)}`;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="hover:bg-raised/60 flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors"
    >
      <span className="text-fg-subtle text-caption w-12 shrink-0 tabular-nums">
        {shortDay(entry.day)}
      </span>
      <span
        className={
          payment
            ? "bg-raised text-fg-muted grid size-9 shrink-0 place-items-center rounded-full"
            : "bg-accent/12 text-accent grid size-9 shrink-0 place-items-center rounded-full"
        }
      >
        {payment ? (
          <ArrowRightLeft className="size-4" />
        ) : (
          <ReceiptText className="size-4" />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium">
          {payment ? who : entry.title}
        </span>
        <span className="text-fg-subtle text-caption truncate">
          {payment
            ? `${money(entry.amount)}${entry.confirmedAt ? " · confirmed" : ""}`
            : who}
        </span>
      </span>
      <span className="text-caption flex shrink-0 flex-col items-end">
        {!mine || lent === 0 ? (
          <span className="text-fg-subtle">
            {mine ? "even" : "not involved"}
          </span>
        ) : payment ? (
          <span className={lent > 0 ? "text-add" : "text-del"}>
            {lent > 0 ? "you paid" : "you got"}
          </span>
        ) : (
          <>
            <span className={lent > 0 ? "text-add" : "text-del"}>
              {lent > 0 ? "you lent" : "you borrowed"}
            </span>
            <span
              className={
                lent > 0
                  ? "text-add font-medium tabular-nums"
                  : "text-del font-medium tabular-nums"
              }
            >
              {money(Math.abs(lent))}
            </span>
          </>
        )}
      </span>
    </button>
  );
}
