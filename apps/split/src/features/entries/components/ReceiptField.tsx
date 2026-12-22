import type { ExpenseForm } from "~/features/entries/components/use-expense-form";
import type { ReceiptRow } from "~/features/entries/components/use-receipt";
import { Button, cn, inputClasses } from "@soroi/ui";
import { X } from "lucide-react";
import { useReceipt } from "~/features/entries/components/use-receipt";
import { amountText, formatMoney } from "~/features/money/amount";

export function ReceiptField({ form }: { form: ExpenseForm }) {
  const { currency } = form.group;
  const money = (minor: number) => formatMoney(minor, currency);
  const {
    text,
    setText,
    receipt,
    rows,
    amounts,
    sum,
    unread,
    matches,
    fill,
    change,
  } = useReceipt(form);

  if (!receipt || !rows.length)
    return (
      <div className="flex flex-col gap-2">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Order or receipt text</span>
          <textarea
            autoFocus
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Copy the whole order from Wolt, Bolt Food or a shop and paste it here"
            rows={5}
            className={cn(inputClasses, "py-2")}
          />
        </label>
        <div className="flex items-center justify-end gap-3">
          {receipt ? (
            <span role="status" className="text-del text-caption">
              {receipt.total
                ? "Found only the total, no items."
                : "Found no prices in this text."}
            </span>
          ) : null}
          <Button onClick={() => fill()} disabled={!text.trim()}>
            Fill in
          </Button>
        </div>
      </div>
    );

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">Lines</span>
        <button
          type="button"
          onClick={() => change([])}
          className="text-accent text-caption cursor-pointer hover:underline"
        >
          Paste again
        </button>
      </div>
      <ul className="flex flex-col gap-1.5">
        {rows.map((row, i) => {
          const set = (patch: Partial<ReceiptRow>) =>
            change(
              rows.map((old, j) => (i === j ? { ...old, ...patch } : old)),
            );
          return (
            <li key={i} className="flex items-center gap-2">
              <input
                value={row.name}
                onChange={(event) => set({ name: event.target.value })}
                aria-label={`Name of line ${i + 1}`}
                className={cn(inputClasses, "h-9 flex-1")}
              />
              <input
                value={row.amount}
                onChange={(event) => set({ amount: event.target.value })}
                aria-label={`Price of line ${i + 1}`}
                aria-invalid={amounts[i] === null}
                className={cn(
                  inputClasses,
                  "h-9 w-24 flex-none text-right tabular-nums",
                )}
              />
              <button
                type="button"
                onClick={() => change(rows.filter((_, j) => i !== j))}
                aria-label={`Remove ${row.name}`}
                className="rounded-chip text-fg-subtle hover:bg-raised hover:text-fg grid size-8 shrink-0 cursor-pointer place-items-center transition-colors"
              >
                <X className="size-4" />
              </button>
            </li>
          );
        })}
      </ul>
      <p
        role="status"
        className={cn(
          "text-caption text-right",
          matches ? "text-fg-subtle" : "text-del",
        )}
      >
        {unread ? (
          "Fix the marked price."
        ) : matches ? (
          receipt.total === null ? (
            "Found no total, so the amount is the sum of the lines."
          ) : (
            "The lines add up to the amount."
          )
        ) : (
          <>
            The lines add up to {money(sum)}, not to the amount.{" "}
            {sum > 0 ? (
              <button
                type="button"
                onClick={() => form.setAmount(amountText(sum, currency))}
                className="text-accent cursor-pointer hover:underline"
              >
                Use {money(sum)}
              </button>
            ) : null}
          </>
        )}
      </p>
      {receipt.otherCurrency ? (
        <p role="status" className="text-del text-caption text-right">
          The text is in {receipt.otherCurrency}, but this group uses {currency}
          . Convert the amount yourself.
        </p>
      ) : null}
    </div>
  );
}
