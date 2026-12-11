import type { GroupData } from "~/features/entries/group-data";
import { amountText } from "~/features/money/amount";

function field(value: string) {
  return /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

// One row per entry, oldest first, and one column per person with what the entry did to their balance.
// The last row holds each person's balance.
export function entriesCsv(group: GroupData) {
  const money = (minor: number) => amountText(minor, group.currency);
  const head = [
    "Date",
    "Description",
    "Kind",
    "Amount",
    "Currency",
    ...group.people.map((item) => item.name),
  ];
  const rows = [...group.entries].reverse().map((item) => {
    const net = new Map(
      item.shares.map((row) => [row.personId, row.paid - row.owed]),
    );
    return [
      item.day,
      item.title,
      item.kind,
      money(item.amount),
      group.currency,
      ...group.people.map((person) => money(net.get(person.id) ?? 0)),
    ];
  });
  const total = new Map(group.balances.map((row) => [row.personId, row.net]));
  rows.push([
    "",
    "Balance",
    "",
    "",
    group.currency,
    ...group.people.map((person) => money(total.get(person.id) ?? 0)),
  ]);
  return [head, ...rows].map((row) => row.map(field).join(",")).join("\n");
}
