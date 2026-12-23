import type {
  EntryData,
  GroupData,
  TransferData,
} from "~/features/entries/group-data";
import { useState } from "react";
import { Button, cn, ConfirmButton, inputClasses, Modal } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { ArrowDown, CircleCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useDeleteEntry } from "~/features/entries/components/use-delete-entry";
import { useSaveEntry } from "~/features/entries/components/use-save-entry";
import { localToday } from "~/features/entries/days";
import { useRefresh } from "~/features/groups/components/use-refresh";
import { amountText, parseAmount } from "~/features/money/amount";
import { useTRPC } from "~/platform/trpc-client";

// A payment from one person to another. It opens empty, from a settle-up suggestion, or on a saved payment.
export function PaymentDialog({
  group,
  entry,
  preset,
  onClose,
}: {
  group: GroupData;
  entry?: EntryData;
  preset?: TransferData;
  onClose: () => void;
}) {
  const cur = group.currency;
  const people = group.people;
  const youId = people.find((item) => item.isYou)?.id;
  const before = {
    from: entry?.shares.find((row) => row.paid > 0)?.personId,
    to: entry?.shares.find((row) => row.owed > 0)?.personId,
  };
  const [from, setFrom] = useState(
    before.from ?? preset?.from ?? youId ?? people[0]?.id ?? "",
  );
  const [to, setTo] = useState(
    before.to ??
      preset?.to ??
      people.find((item) => item.id !== from)?.id ??
      "",
  );
  const start = entry?.amount ?? preset?.amount;
  const [amount, setAmount] = useState(
    start === undefined ? "" : amountText(start, cur),
  );
  const [day, setDay] = useState(entry?.day ?? localToday());
  const total = parseAmount(amount, cur);
  const nameOf = (id: string) => people.find((item) => item.id === id)?.name;

  const { save, baseRevision, newId } = useSaveEntry(group.id, entry, () => {
    onClose();
    if (!entry) toast.success("Payment recorded.");
  });
  const remove = useDeleteEntry(group.id, onClose);
  const trpc = useTRPC();
  const refresh = useRefresh(group.id);
  const confirm = useMutation(
    trpc.entries.confirm.mutationOptions({
      onSuccess: async () => {
        await refresh();
        toast.success("Payment confirmed.");
        onClose();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const receiverIsYou = before.to !== undefined && before.to === youId;
  const problem =
    from === to
      ? "Pick two different people."
      : !total
        ? "Give the amount."
        : null;

  const select = (
    value: string,
    onChange: (id: string) => void,
    label: string,
  ) => (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-label={label}
      className={cn(inputClasses, "h-10")}
    >
      {people.map((item) => (
        <option key={item.id} value={item.id}>
          {item.isYou ? `${item.name} (you)` : item.name}
        </option>
      ))}
    </select>
  );

  return (
    <Modal title={entry ? "Edit payment" : "Record payment"} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (problem || !total) return;
          save.mutate({
            groupId: group.id,
            id: newId,
            entryId: entry?.id,
            baseRevision,
            kind: "payment",
            title: `${nameOf(from)} paid ${nameOf(to)}`,
            amount: total,
            day,
            payers: [{ personId: from, paid: total }],
            split: { mode: "exact", parts: [{ personId: to, value: total }] },
          });
        }}
      >
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">From</span>
          {select(from, setFrom, "Who paid")}
        </div>
        <ArrowDown className="text-fg-subtle mx-auto size-4" />
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">To</span>
          {select(to, setTo, "Who got the money")}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">
              Amount <span className="text-fg-subtle font-normal">{cur}</span>
            </span>
            <input
              autoFocus
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="0.00"
              aria-invalid={amount !== "" && !total}
              className={cn(inputClasses, "h-10 text-right tabular-nums")}
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Date</span>
            <input
              type="date"
              value={day}
              onChange={(event) => setDay(event.target.value)}
              className={cn(inputClasses, "h-10")}
            />
          </label>
        </div>
        {entry ? (
          entry.confirmedAt ? (
            <p className="text-add flex items-center gap-2 text-sm">
              <CircleCheck className="size-4" />
              {receiverIsYou ? "You" : nameOf(before.to ?? "")} confirmed
              getting this payment.
            </p>
          ) : receiverIsYou ? (
            <div className="bg-raised/60 rounded-control flex items-center gap-3 p-3">
              <p className="text-fg-muted min-w-0 flex-1 text-sm">
                Did {nameOf(before.from ?? "") ?? "the money"}&apos;s payment
                arrive?
              </p>
              <Button
                size="sm"
                loading={confirm.isPending}
                onClick={() => confirm.mutate({ entryId: entry.id })}
              >
                <CircleCheck />
                Confirm I got it
              </Button>
            </div>
          ) : (
            <p className="text-fg-subtle text-caption">
              {nameOf(before.to ?? "") ?? "The receiver"} has not confirmed
              getting this payment.
            </p>
          )
        ) : null}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {entry ? (
            <ConfirmButton
              variant="ghost"
              className="mr-auto"
              confirmLabel="Delete for real"
              loading={remove.isPending}
              onConfirm={() => remove.mutate({ entryId: entry.id })}
            >
              <Trash2 />
              Delete
            </ConfirmButton>
          ) : null}
          {problem && amount ? (
            <span className="text-fg-subtle text-caption">{problem}</span>
          ) : null}
          <Button onClick={onClose}>Cancel</Button>
          <Button
            type="submit"
            variant="primary"
            disabled={problem !== null}
            loading={save.isPending}
          >
            {entry ? "Save" : "Record"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
