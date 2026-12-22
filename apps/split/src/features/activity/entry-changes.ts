import type { SplitMode } from "~/features/money/split";
import { shortDay } from "~/features/entries/days";
import { formatMoney } from "~/features/money/amount";

// An entry as the activity log describes it. Shares hold every person in the entry.
// The names map lists the group's people in group order; change lines follow that order.
export type EntrySnapshot = {
  kind: "expense" | "payment";
  title: string;
  amount: number;
  day: string;
  note: string;
  splitMode: SplitMode;
  shares: { personId: string; paid: number; owed: number }[];
  receiptId: string | null;
};

const MODE_TEXT: Record<SplitMode, string> = {
  equal: "equally",
  exact: "by amounts",
  percent: "by percent",
  shares: "by shares",
};
const MAX_LINES = 6;

export function entryTexts(names: Map<string, string>, currency: string) {
  const money = (minor: number) => formatMoney(minor, currency);
  const name = (id: string | undefined) => (id && names.get(id)) || "someone";
  const payers = (snap: EntrySnapshot) =>
    snap.shares.filter((row) => row.paid > 0);
  const from = (snap: EntrySnapshot) => name(payers(snap)[0]?.personId);
  const to = (snap: EntrySnapshot) =>
    name(snap.shares.find((row) => row.owed > 0)?.personId);

  // '"Dinner" (€118.40)', or 'the payment Toomas paid Jaan €50.00'.
  function label(snap: EntrySnapshot) {
    return snap.kind === "payment"
      ? `the payment ${from(snap)} paid ${to(snap)} ${money(snap.amount)}`
      : `"${snap.title}" (${money(snap.amount)})`;
  }

  function paidBy(snap: EntrySnapshot) {
    const list = payers(snap);
    return list.length === 1
      ? name(list[0]!.personId)
      : list
          .map((row) => `${name(row.personId)} ${money(row.paid)}`)
          .join(", ");
  }

  function added(snap: EntrySnapshot) {
    return snap.kind === "payment"
      ? `recorded that ${from(snap)} paid ${to(snap)} ${money(snap.amount)}`
      : `added ${label(snap)}, paid by ${paidBy(snap)}`;
  }

  // One line per change. Empty when nothing a person would see changed.
  function changes(before: EntrySnapshot, after: EntrySnapshot) {
    const lines: string[] = [];
    if (before.title !== after.title && after.kind === "expense")
      lines.push(`title "${before.title}" → "${after.title}"`);
    if (before.amount !== after.amount)
      lines.push(`amount ${money(before.amount)} → ${money(after.amount)}`);
    if (before.day !== after.day)
      lines.push(`date ${shortDay(before.day)} → ${shortDay(after.day)}`);
    if (after.kind === "payment") {
      if (from(before) !== from(after))
        lines.push(`from ${from(before)} → ${from(after)}`);
      if (to(before) !== to(after))
        lines.push(`to ${to(before)} → ${to(after)}`);
    } else {
      if (paidBy(before) !== paidBy(after))
        lines.push(`paid by ${paidBy(before)} → ${paidBy(after)}`);
      if (before.splitMode !== after.splitMode)
        lines.push(
          `split ${MODE_TEXT[before.splitMode]} → ${MODE_TEXT[after.splitMode]}`,
        );
      const owedBefore = new Map(
        before.shares.map((r) => [r.personId, r.owed]),
      );
      const owedAfter = new Map(after.shares.map((r) => [r.personId, r.owed]));
      const people = [...names.keys()];
      const inSplit = (owed: Map<string, number>, id: string) =>
        (owed.get(id) ?? 0) > 0;
      // In an equal split the shares follow the amount, so only who is in the split is news.
      const moved = people.filter((id) =>
        before.splitMode === "equal" && after.splitMode === "equal"
          ? inSplit(owedBefore, id) !== inSplit(owedAfter, id)
          : (owedBefore.get(id) ?? 0) !== (owedAfter.get(id) ?? 0),
      );
      for (const id of moved.slice(0, MAX_LINES))
        lines.push(
          after.splitMode === "equal" && before.splitMode === "equal"
            ? `${name(id)} ${inSplit(owedAfter, id) ? "joined" : "left"} the split`
            : `${name(id)}'s share ${money(owedBefore.get(id) ?? 0)} → ${money(owedAfter.get(id) ?? 0)}`,
        );
      if (moved.length > MAX_LINES)
        lines.push(`and ${moved.length - MAX_LINES} more people`);
    }
    if (before.note !== after.note) lines.push("note changed");
    if (before.receiptId !== after.receiptId)
      lines.push(
        `receipt photo ${!before.receiptId ? "added" : after.receiptId ? "replaced" : "removed"}`,
      );
    return lines;
  }

  return {
    added,
    edited: (snap: EntrySnapshot) => `edited ${label(snap)}`,
    deleted: (snap: EntrySnapshot) => `deleted ${label(snap)}`,
    restored: (snap: EntrySnapshot) => `brought back ${label(snap)}`,
    confirmed: (snap: EntrySnapshot) =>
      `confirmed getting ${money(snap.amount)} from ${from(snap)}`,
    changes,
  };
}
