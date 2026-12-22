import type { ExpenseForm } from "~/features/entries/components/use-expense-form";
import type { Receipt } from "~/features/entries/receipt-text";
import { useState } from "react";
import { parseLineAmount, readReceipt } from "~/features/entries/receipt-text";
import { amountText } from "~/features/money/amount";

export type ReceiptRow = { name: string; amount: string };

const MAX_NOTE = 2000;

const noteOf = (rows: ReceiptRow[]) =>
  rows
    .map((row) => `${row.name} ${row.amount}`)
    .join("; ")
    .slice(0, MAX_NOTE);

// An expense stores no lines. They fill the title, the amount and the note, and check the amount.
export function useReceipt(form: ExpenseForm) {
  const { currency } = form.group;
  const [text, setText] = useState("");
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [rows, setRows] = useState<ReceiptRow[]>([]);

  const amounts = rows.map((row) => parseLineAmount(row.amount, currency));
  const sum = amounts.reduce<number>((all, item) => all + (item ?? 0), 0);
  const unread = amounts.includes(null);

  function fill(source = text) {
    const found = readReceipt(source, currency);
    setText(source);
    setReceipt(found);
    const next = found.lines.map((line) => ({
      name: line.quantity > 1 ? `${line.quantity} × ${line.name}` : line.name,
      amount: amountText(line.amount, currency),
    }));
    setRows(next);
    const total =
      found.total ?? found.lines.reduce((all, line) => all + line.amount, 0);
    if (total > 0) form.setAmount(amountText(total, currency));
    if (!form.title.trim()) form.setTitle(found.title.slice(0, 200));
    form.setNote(
      [form.note, noteOf(next)].filter(Boolean).join("; ").slice(0, MAX_NOTE),
    );
  }

  // The note follows the lines until someone rewrites that part of it.
  function change(next: ReceiptRow[]) {
    const note = form.note.replace(noteOf(rows), () => noteOf(next));
    form.setNote(next.length ? note : note.replace(/; $/, ""));
    setRows(next);
    if (!next.length) setReceipt(null);
  }

  return {
    text,
    setText,
    receipt,
    rows,
    amounts,
    sum,
    unread,
    matches: !unread && sum === form.total,
    fill,
    change,
  };
}
