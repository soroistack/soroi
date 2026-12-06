import type { GroupData, TransferData } from "~/features/entries/group-data";
import { Avatar, Button, cn } from "@soroi/ui";
import { ArrowRight, PartyPopper } from "lucide-react";
import { formatMoney } from "~/features/money/amount";

export function BalancePanel({
  group,
  onSettle,
}: {
  group: GroupData;
  onSettle: (transfer: TransferData) => void;
}) {
  const people = new Map(group.people.map((item) => [item.id, item]));
  const name = (id: string) => {
    const person = people.get(id);
    return person?.isYou ? "You" : (person?.name ?? "Someone");
  };
  const money = (minor: number) => formatMoney(minor, group.currency);
  const widest = Math.max(1, ...group.balances.map((row) => Math.abs(row.net)));

  return (
    <div className="flex flex-col gap-6">
      <section className="border-line rounded-panel bg-surface flex flex-col gap-3 border p-4">
        <h2 className="font-display text-sm font-medium">Balances</h2>
        <ul className="flex flex-col gap-2.5">
          {group.balances.map((row) => (
            <li key={row.personId} className="flex flex-col gap-1">
              <div className="flex items-center gap-2 text-sm">
                <Avatar
                  name={people.get(row.personId)?.name ?? null}
                  email={null}
                  className="size-6"
                />
                <span className="min-w-0 flex-1 truncate">
                  {name(row.personId)}
                </span>
                <span
                  className={cn(
                    "font-medium tabular-nums",
                    row.net > 0 && "text-add",
                    row.net < 0 && "text-del",
                    row.net === 0 && "text-fg-subtle",
                  )}
                >
                  {row.net > 0 ? "+" : row.net < 0 ? "−" : ""}
                  {money(Math.abs(row.net))}
                </span>
              </div>
              <div className="bg-raised flex h-1 overflow-hidden rounded-full">
                <span
                  className={row.net >= 0 ? "bg-add" : "bg-del"}
                  style={{ width: `${(Math.abs(row.net) / widest) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
        <p className="text-fg-subtle text-caption">
          Total spent {money(group.spent)}
        </p>
      </section>

      <section className="border-line rounded-panel bg-surface flex flex-col gap-3 border p-4">
        <h2 className="font-display text-sm font-medium">Settle up</h2>
        {group.plan.length === 0 ? (
          <p className="text-fg-muted flex items-center gap-2 text-sm">
            <PartyPopper className="text-accent size-4" />
            Everyone is even.
          </p>
        ) : (
          <>
            <ul className="flex flex-col gap-2">
              {group.plan.map((move) => (
                <li
                  key={`${move.from}-${move.to}`}
                  className="flex items-center gap-2 text-sm"
                >
                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5">
                    <span className="truncate">{name(move.from)}</span>
                    <ArrowRight className="text-fg-subtle size-3.5 shrink-0" />
                    <span className="truncate">{name(move.to)}</span>
                    <span className="font-medium tabular-nums">
                      {money(move.amount)}
                    </span>
                  </span>
                  <Button size="sm" onClick={() => onSettle(move)}>
                    Record
                  </Button>
                </li>
              ))}
            </ul>
            <p className="text-fg-subtle text-caption">
              The fewest payments that make everyone even.
            </p>
          </>
        )}
      </section>
    </div>
  );
}
