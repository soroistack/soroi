import type { EntryData, GroupData } from "~/features/entries/group-data";
import { Button, cn, ConfirmButton, inputClasses, Modal } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PayersField } from "~/features/entries/components/PayersField";
import { SplitField } from "~/features/entries/components/SplitField";
import { useDeleteEntry } from "~/features/entries/components/use-delete-entry";
import { useExpenseForm } from "~/features/entries/components/use-expense-form";
import { useRefresh } from "~/features/groups/components/use-refresh";
import { useTRPC } from "~/platform/trpc-client";

export function ExpenseDialog({
  group,
  entry,
  onClose,
}: {
  group: GroupData;
  entry?: EntryData;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const refresh = useRefresh(group.id);
  const form = useExpenseForm(group, entry);
  const save = useMutation(
    trpc.entries.save.mutationOptions({
      onSuccess: async () => {
        await refresh();
        onClose();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const remove = useDeleteEntry(group.id, onClose);

  return (
    <Modal title={entry ? "Edit expense" : "Add expense"} onClose={onClose}>
      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (form.problem || !form.total) return;
          save.mutate({
            groupId: group.id,
            entryId: entry?.id,
            kind: "expense",
            title: form.title,
            amount: form.total,
            day: form.day,
            note: form.note,
            payers: form.payers,
            split: { mode: form.mode, parts: form.parts },
          });
        }}
      >
        <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">What for</span>
            <input
              autoFocus
              value={form.title}
              onChange={(event) => form.setTitle(event.target.value)}
              placeholder="Dinner, tickets, groceries"
              maxLength={200}
              className={cn(inputClasses, "h-10")}
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">
              Amount{" "}
              <span className="text-fg-subtle font-normal">
                {group.currency}
              </span>
            </span>
            <input
              inputMode="decimal"
              value={form.amount}
              onChange={(event) => form.setAmount(event.target.value)}
              placeholder="0.00"
              aria-invalid={form.amount !== "" && !form.total}
              className={cn(inputClasses, "h-10 text-right tabular-nums")}
            />
          </label>
        </div>
        <p className="text-fg-subtle text-caption -mt-3">
          Tip: type 12.40+8.60 to add up a receipt.
        </p>

        <PayersField form={form} />
        <SplitField form={form} />

        <div className="grid gap-3 sm:grid-cols-[9rem_1fr]">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Date</span>
            <input
              type="date"
              value={form.day}
              onChange={(event) => form.setDay(event.target.value)}
              className={cn(inputClasses, "h-10")}
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Note</span>
            <input
              value={form.note}
              onChange={(event) => form.setNote(event.target.value)}
              placeholder="Optional"
              maxLength={2000}
              className={cn(inputClasses, "h-10")}
            />
          </label>
        </div>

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
          {form.problem && form.amount ? (
            <span className="text-fg-subtle text-caption">{form.problem}</span>
          ) : null}
          <Button onClick={onClose}>Cancel</Button>
          <Button
            type="submit"
            variant="primary"
            disabled={form.problem !== null}
            loading={save.isPending}
          >
            {entry ? "Save" : "Add"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
