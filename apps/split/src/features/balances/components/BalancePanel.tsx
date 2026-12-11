import type {
  EntryData,
  GroupData,
  TransferData,
} from "~/features/entries/group-data";
import { useState } from "react";
import { Avatar, Button, cn } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { ArrowRight, PartyPopper } from "lucide-react";
import { toast } from "sonner";
import { shortDay } from "~/features/entries/days";
import { useRefresh } from "~/features/groups/components/use-refresh";
import { formatMoney } from "~/features/money/amount";
import { DetailsNudge } from "~/features/payments/components/DetailsNudge";
import { waitsForYou } from "~/features/payments/pay-details";
import { useTRPC } from "~/platform/trpc-client";

export function BalancePanel({
  group,
  onSettle,
  onPay,
  onOpenEntry,
}: {
  group: GroupData;
  onSettle: (transfer: TransferData) => void;
  onPay: (transfer: TransferData) => void;
  onOpenEntry: (entry: EntryData) => void;
}) {
  const trpc = useTRPC();
  const refresh = useRefresh(group.id);
  const [now] = useState(() => Date.now());
  const people = new Map(group.people.map((item) => [item.id, item]));
  const you = group.people.find((item) => item.isYou);
  const name = (id: string) => {
    const person = people.get(id);
    return person?.isYou ? "You" : (person?.name ?? "Someone");
  };
  const money = (minor: number) => formatMoney(minor, group.currency);
  const widest = Math.max(1, ...group.balances.map((row) => Math.abs(row.net)));
  const owedToYou = group.plan.filter((move) => move.to === you?.id);
  const toConfirm = group.entries.filter((entry) =>
    waitsForYou(entry, you?.id, now),
  );
  const confirm = useMutation(
    trpc.entries.confirm.mutationOptions({
      onSuccess: () => refresh(),
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <div className="flex flex-col gap-6">
      {you && !you.payTo.length && owedToYou.length ? (
        <DetailsNudge
          text={`${owedToYou.map((move) => name(move.from)).join(", ")} ${owedToYou.length === 1 ? "owes" : "owe"} you money. Add payment details so they can pay you back.`}
        />
      ) : null}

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
            <ul className="flex flex-col gap-3">
              {group.plan.map((move) => {
                const yours = move.from === you?.id;
                const receiver = people.get(move.to);
                return (
                  <li
                    key={`${move.from}-${move.to}`}
                    className="flex items-center gap-2 text-sm"
                  >
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="flex flex-wrap items-center gap-x-1.5">
                        <span className="truncate">{name(move.from)}</span>
                        <ArrowRight className="text-fg-subtle size-3.5 shrink-0" />
                        <span className="truncate">{name(move.to)}</span>
                        <span className="font-medium tabular-nums">
                          {money(move.amount)}
                        </span>
                      </span>
                      {yours ? (
                        <span className="text-fg-subtle text-caption truncate">
                          {receiver?.payTo.length
                            ? receiver.payTo.join(" · ")
                            : "No payment details yet"}
                        </span>
                      ) : null}
                    </span>
                    {yours ? (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => onPay(move)}
                      >
                        Pay
                      </Button>
                    ) : (
                      <Button size="sm" onClick={() => onSettle(move)}>
                        Record
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
            <p className="text-fg-subtle text-caption">
              The fewest payments that make everyone even.
            </p>
          </>
        )}
      </section>

      {toConfirm.length ? (
        <section className="rounded-panel bg-surface flex flex-col gap-3 p-4">
          <h2 className="font-display text-sm font-medium">
            Did the money arrive?
          </h2>
          <ul className="flex flex-col gap-2">
            {toConfirm.map((entry) => {
              const from = entry.shares.find((row) => row.paid > 0)?.personId;
              return (
                <li key={entry.id} className="flex items-center gap-2 text-sm">
                  <button
                    type="button"
                    onClick={() => onOpenEntry(entry)}
                    className="min-w-0 flex-1 cursor-pointer truncate text-left hover:underline"
                  >
                    {name(from ?? "")} paid you{" "}
                    <span className="font-medium tabular-nums">
                      {money(entry.amount)}
                    </span>
                    <span className="text-fg-subtle">
                      {" "}
                      · {shortDay(entry.day)}
                    </span>
                  </button>
                  <Button
                    size="sm"
                    loading={
                      confirm.isPending &&
                      confirm.variables?.entryId === entry.id
                    }
                    onClick={() => confirm.mutate({ entryId: entry.id })}
                  >
                    Confirm
                  </Button>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
