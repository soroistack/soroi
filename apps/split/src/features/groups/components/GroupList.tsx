import { useState } from "react";
import { Button, cn, PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Plus, Users } from "lucide-react";
import { NetLabel } from "~/features/balances/components/NetLabel";
import { NewGroupDialog } from "~/features/groups/components/NewGroupDialog";
import { formatMoney } from "~/features/money/amount";
import { DetailsNudge } from "~/features/payments/components/DetailsNudge";
import { useTRPC } from "~/platform/trpc-client";

export function GroupList() {
  const trpc = useTRPC();
  const { data: groups } = useSuspenseQuery(trpc.groups.list.queryOptions());
  const { data: payments } = useSuspenseQuery(
    trpc.payments.mine.queryOptions(),
  );
  const [creating, setCreating] = useState(false);

  // Groups can have different currencies, so the sums are per currency.
  const sums = (sign: 1 | -1) => {
    const total = new Map<string, number>();
    for (const row of groups) {
      if (row.myNet === null || row.myNet * sign <= 0) continue;
      total.set(
        row.currency,
        (total.get(row.currency) ?? 0) + row.myNet * sign,
      );
    }
    return [...total].map(([cur, minor]) => formatMoney(minor, cur));
  };
  const owed = sums(1);
  const owe = sums(-1);
  const asker = payments.requests[0]?.fromName;
  const nudge = payments.methods.length
    ? null
    : asker
      ? `${asker} asked for your payment details, to pay you back.`
      : owed.length
        ? "People owe you money. Add payment details so they can pay you back."
        : null;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 overflow-y-auto px-4 py-10 sm:px-6">
      <PageHeader
        title="Split"
        description="Shared costs of trips, flats and teams. Everyone you add sees the group."
        actions={
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus />
            New group
          </Button>
        }
      />
      {owed.length || owe.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="border-line rounded-panel bg-surface flex flex-col gap-1 border p-4">
            <span className="text-fg-subtle text-caption">You are owed</span>
            <span
              className={cn(
                "font-display text-lg tabular-nums",
                owed.length ? "text-add" : "text-fg-subtle",
              )}
            >
              {owed.length ? owed.join(" + ") : "Nothing"}
            </span>
          </div>
          <div className="border-line rounded-panel bg-surface flex flex-col gap-1 border p-4">
            <span className="text-fg-subtle text-caption">You owe</span>
            <span
              className={cn(
                "font-display text-lg tabular-nums",
                owe.length ? "text-del" : "text-fg-subtle",
              )}
            >
              {owe.length ? owe.join(" + ") : "Nothing"}
            </span>
          </div>
        </div>
      ) : null}
      {nudge ? <DetailsNudge text={nudge} /> : null}
      {groups.length === 0 ? (
        <div className="border-line rounded-panel flex flex-col items-center gap-3 border border-dashed px-6 py-16 text-center">
          <Users className="text-fg-subtle size-8" />
          <p className="text-fg-muted max-w-sm">
            No groups yet. Make one for a trip, your flat or the team lunch, and
            add the people who share the costs.
          </p>
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus />
            New group
          </Button>
        </div>
      ) : (
        <ul className="border-line rounded-panel divide-line bg-surface divide-y border">
          {groups.map((row) => (
            <li key={row.id}>
              <Link
                to="/g/$groupId"
                params={{ groupId: row.id }}
                className="hover:bg-raised/60 flex items-center gap-4 px-4 py-3.5 transition-colors"
              >
                <span className="bg-accent/12 text-accent grid size-9 shrink-0 place-items-center rounded-full">
                  <Users className="size-4" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">{row.name}</span>
                  <span className="text-fg-subtle text-caption truncate">
                    {row.people
                      .map((item) => (item.isYou ? "you" : item.name))
                      .join(", ") || "No people yet"}
                  </span>
                </span>
                <span className="text-caption shrink-0 text-right">
                  {row.myNet === null ? (
                    <span className="text-fg-subtle">{row.currency}</span>
                  ) : (
                    <NetLabel net={row.myNet} currency={row.currency} />
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {creating ? <NewGroupDialog onClose={() => setCreating(false)} /> : null}
    </div>
  );
}
