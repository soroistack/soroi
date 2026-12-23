import type { ExpenseForm } from "~/features/entries/components/use-expense-form";
import type { Receipt } from "~/features/entries/receipt-text";
import { useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import { X } from "lucide-react";
import { parseLineAmount, readReceipt } from "~/features/entries/receipt-text";
import { amountText, formatMoney } from "~/features/money/amount";

type Row = { name: string; amount: string };

const MAX_NOTE = 2000;

const noteOf = (rows: Row[]) =>
  rows
    .map((row) => `${row.name} ${row.amount}`)
    .join("; ")
    .slice(0, MAX_NOTE);

// An expense stores no lines. They fill the title, the amount and the note, and check the amount.
export function ReceiptField({ form }: { form: ExpenseForm }) {
  const { currency } = form.group;
  const money = (minor: number) => formatMoney(minor, currency);
  const [text, setText] = useState("");
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [filled, setFilled] = useState({ title: "", amount: "" });

  const amounts = rows.map((row) => parseLineAmount(row.amount, currency));
  const sum = amounts.reduce<number>((all, item) => all + (item ?? 0), 0);

  function fill() {
    const found = readReceipt(text, currency);
    setReceipt(found);
    const next = found.lines.map((line) => ({
      name: line.quantity > 1 ? `${line.quantity} × ${line.name}` : line.name,
      amount: amountText(line.amount, currency),
    }));
    setRows(next);
    const total =
      found.total ?? found.lines.reduce((all, line) => all + line.amount, 0);
    // What an earlier text filled in goes. What the person typed stays.
    const title = found.title.slice(0, 200);
    const amount = total > 0 ? amountText(total, currency) : "";
    if (!form.title.trim() || form.title === filled.title) form.setTitle(title);
    if (amount || form.amount === filled.amount) form.setAmount(amount);
    setFilled({ title, amount });
    form.setNote(
      [form.note, noteOf(next)].filter(Boolean).join("; ").slice(0, MAX_NOTE),
    );
  }

  // The note follows the lines until someone rewrites that part of it.
  function change(next: Row[]) {
    const note = form.note.replace(noteOf(rows), () => noteOf(next));
    form.setNote(next.length ? note : note.replace(/; $/, ""));
    setRows(next);
    if (!next.length) setReceipt(null);
  }

  const currencyWarning = receipt?.otherCurrency ? (
    <p role="status" className="text-del text-caption text-right">
      The text is in {receipt.otherCurrency}, but this group uses {currency}.
      Convert the amount yourself.
    </p>
  ) : null;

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
          <Button onClick={fill} disabled={!text.trim()}>
            Fill in
          </Button>
        </div>
        {currencyWarning}
      </div>
    );

  const unread = amounts.includes(null);
  const matches = !unread && sum === form.total;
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
          const set = (patch: Partial<Row>) =>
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
      {currencyWarning}
    </div>
  );
}
