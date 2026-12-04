import type { EntryData, TransferData } from "~/features/entries/group-data";
import { useState } from "react";
import { Button } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRightLeft,
  Download,
  Plus,
  Settings,
} from "lucide-react";
import { BalancePanel } from "~/features/balances/components/BalancePanel";
import { NetLabel } from "~/features/balances/components/NetLabel";
import { EntryList } from "~/features/entries/components/EntryList";
import { ExpenseDialog } from "~/features/entries/components/ExpenseDialog";
import { PaymentDialog } from "~/features/entries/components/PaymentDialog";
import { entriesCsv } from "~/features/entries/entries-csv";
import { GroupSettingsDialog } from "~/features/groups/components/GroupSettingsDialog";
import { useTRPC } from "~/platform/trpc-client";

type Open =
  | { kind: "expense"; entry?: EntryData }
  | { kind: "payment"; entry?: EntryData; preset?: TransferData }
  | { kind: "settings" }
  | null;

// Other members add expenses too, so the page asks for changes every few seconds.
const POLL_MS = 10_000;

export function GroupPage() {
  const trpc = useTRPC();
  const { groupId } = useParams({ from: "/_app/g/$groupId" });
  const { data: group } = useSuspenseQuery({
    ...trpc.entries.group.queryOptions({ groupId }),
    refetchInterval: POLL_MS,
  });
  const [open, setOpen] = useState<Open>(null);
  const you = group.people.find((item) => item.isYou);
  const myNet = you
    ? (group.balances.find((row) => row.personId === you.id)?.net ?? 0)
    : null;
  const canPay = group.people.length >= 2;

  function download() {
    const blob = new Blob([entriesCsv(group)], { type: "text/csv" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${group.name}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-4">
          <Link
            to="/"
            className="text-fg-subtle hover:text-fg text-caption flex w-fit items-center gap-1.5"
          >
            <ArrowLeft className="size-3.5" />
            All groups
          </Link>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex min-w-0 flex-col gap-1">
              <h1 className="font-display text-title truncate font-medium tracking-tight">
                {group.name}
              </h1>
              <p className="text-fg-muted text-sm first-letter:uppercase">
                {myNet === null ? (
                  "You are not in this group."
                ) : (
                  <NetLabel net={myNet} currency={group.currency} />
                )}
              </p>
            </div>
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Download CSV"
                title="Download CSV"
                onClick={download}
              >
                <Download />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Group settings"
                title="Group settings"
                onClick={() => setOpen({ kind: "settings" })}
              >
                <Settings />
              </Button>
              <Button
                className="flex-1 sm:flex-none"
                disabled={!canPay}
                onClick={() => setOpen({ kind: "payment" })}
              >
                <ArrowRightLeft />
                Record payment
              </Button>
              <Button
                variant="primary"
                className="flex-1 sm:flex-none"
                disabled={!group.people.length}
                onClick={() => setOpen({ kind: "expense" })}
              >
                <Plus />
                Add expense
              </Button>
            </div>
          </div>
        </div>

        {group.people.length === 0 ? (
          <div className="border-line rounded-panel flex flex-col items-center gap-3 border border-dashed px-6 py-10 text-center">
            <p className="text-fg-muted max-w-sm">
              Add the people who share costs in this group first.
            </p>
            <Button onClick={() => setOpen({ kind: "settings" })}>
              <Plus />
              Add people
            </Button>
          </div>
        ) : (
          <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
            <div className="order-2 lg:order-1">
              <EntryList
                group={group}
                onOpen={(entry) => setOpen({ kind: entry.kind, entry })}
              />
            </div>
            <aside className="order-1 lg:sticky lg:top-6 lg:order-2">
              <BalancePanel
                group={group}
                onSettle={(preset) => setOpen({ kind: "payment", preset })}
              />
            </aside>
          </div>
        )}
      </div>

      {open?.kind === "expense" ? (
        <ExpenseDialog
          group={group}
          entry={open.entry}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {open?.kind === "payment" ? (
        <PaymentDialog
          group={group}
          entry={open.entry}
          preset={open.preset}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {open?.kind === "settings" ? (
        <GroupSettingsDialog group={group} onClose={() => setOpen(null)} />
      ) : null}
    </div>
  );
}
