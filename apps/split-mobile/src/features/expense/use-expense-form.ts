import type { EntryData, GroupData } from "~/features/api/types";
import type { SplitMode, SplitPart } from "~/features/money/split";
import { useState } from "react";
import { localToday } from "~/features/entries/days";
import { amountText, parseAmount, parseWeight } from "~/features/money/amount";
import { checkPayers, divide, splitOwed } from "~/features/money/split";

export type ExpenseForm = ReturnType<typeof useExpenseForm>;

// A copy of apps/split use-expense-form.ts: change both together.
// The expense form keeps what people type as text. The amounts in minor units are worked out on each render.
export function useExpenseForm(group: GroupData, entry?: EntryData) {
  const cur = group.currency;
  const ids = group.people.map((item) => item.id);
  const youId = group.people.find((item) => item.isYou)?.id ?? ids[0] ?? "";
  const payersBefore = entry?.shares.filter((row) => row.paid > 0) ?? [];

  const [title, setTitle] = useState(entry?.title ?? "");
  const [amount, setAmount] = useState(
    entry ? amountText(entry.amount, cur) : "",
  );
  const [day, setDay] = useState(entry?.day ?? localToday());
  const [note, setNote] = useState(entry?.note ?? "");
  // A data URI of a new receipt photo. null removes the saved one, undefined keeps it.
  const [photo, setPhoto] = useState<string | null>();
  const [several, setSeveral] = useState(payersBefore.length > 1);
  const [payer, setPayer] = useState(payersBefore[0]?.personId ?? youId);
  const [paid, setPaid] = useState<Record<string, string>>(
    Object.fromEntries(
      payersBefore.map((row) => [row.personId, amountText(row.paid, cur)]),
    ),
  );
  const [mode, setMode] = useState<SplitMode>(entry?.splitMode ?? "equal");
  const [included, setIncluded] = useState<Set<string>>(
    new Set(
      entry
        ? entry.shares
            .filter((row) => row.weight !== null || row.owed > 0)
            .map((row) => row.personId)
        : ids,
    ),
  );
  const [values, setValues] = useState<Record<string, string>>(() => {
    if (!entry) return {};
    return Object.fromEntries(
      entry.shares.flatMap((row) => {
        if (entry.splitMode === "exact")
          return row.owed > 0
            ? [[row.personId, amountText(row.owed, cur)]]
            : [];
        if (entry.splitMode === "equal" || row.weight === null) return [];
        return [[row.personId, String(row.weight)]];
      }),
    );
  });

  const total = parseAmount(amount, cur);

  const payers = several
    ? ids.flatMap((id) => {
        const value = parseAmount(paid[id] ?? "", cur);
        return value ? [{ personId: id, paid: value }] : [];
      })
    : [{ personId: payer, paid: total ?? 0 }];
  const paidSum = payers.reduce((sum, row) => sum + row.paid, 0);

  const parts: SplitPart[] =
    mode === "equal"
      ? ids
          .filter((id) => included.has(id))
          .map((id) => ({ personId: id, value: 1 }))
      : ids.flatMap((id) => {
          const text = values[id] ?? "";
          const value =
            mode === "exact" ? parseAmount(text, cur) : parseWeight(text);
          return value ? [{ personId: id, value }] : [];
        });
  const partSum = parts.reduce((sum, row) => sum + row.value, 0);
  const split = total ? splitOwed(total, mode, parts) : null;
  const owedOf = new Map(
    split?.ok ? split.owed.map((row) => [row.personId, row.owed]) : [],
  );

  // A new mode starts from an even split among the people in the split now, so the form is valid at once.
  function changeMode(next: SplitMode) {
    if (next === mode) return;
    const chosen = parts.length ? parts.map((row) => row.personId) : ids;
    setMode(next);
    if (next === "equal") return setIncluded(new Set(chosen));
    if (next === "shares")
      return setValues(Object.fromEntries(chosen.map((id) => [id, "1"])));
    const even =
      next === "percent"
        ? divide(
            100 * 10_000,
            chosen.map(() => 1),
          ).map((n) => String(n / 10_000))
        : total
          ? divide(
              total,
              chosen.map(() => 1),
            ).map((n) => amountText(n, cur))
          : [];
    setValues(Object.fromEntries(chosen.map((id, i) => [id, even[i] ?? ""])));
  }

  const problem = !title.trim()
    ? "Say what it was for."
    : !total
      ? "Give the amount."
      : (checkPayers(total, payers) ??
        (split && !split.ok ? split.error : null));

  return {
    group,
    title,
    setTitle,
    amount,
    setAmount,
    day,
    setDay,
    note,
    setNote,
    photo,
    setPhoto,
    several,
    setSeveral,
    payer,
    setPayer,
    paid,
    setPaid,
    mode,
    changeMode,
    included,
    setIncluded,
    values,
    setValues,
    total,
    payers,
    paidSum,
    parts,
    partSum,
    owedOf,
    problem,
  };
}
