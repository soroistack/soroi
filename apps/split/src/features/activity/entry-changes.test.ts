import type { EntrySnapshot } from "~/features/activity/entry-changes";
import { describe, expect, it } from "vitest";
import { entryTexts } from "~/features/activity/entry-changes";

const names = new Map([
  ["m", "Mari"],
  ["j", "Jaan"],
  ["t", "Toomas"],
]);
const texts = entryTexts(names, "EUR");

const dinner: EntrySnapshot = {
  kind: "expense",
  title: "Dinner",
  amount: 9000,
  day: "2026-12-01",
  note: "",
  splitMode: "equal",
  shares: [
    { personId: "j", paid: 0, owed: 3000 },
    { personId: "m", paid: 9000, owed: 3000 },
    { personId: "t", paid: 0, owed: 3000 },
  ],
  receiptId: null,
};

describe("entry texts", () => {
  it("says who paid what", () => {
    expect(texts.added(dinner)).toBe('added "Dinner" (€90.00), paid by Mari');
    const payment: EntrySnapshot = {
      ...dinner,
      kind: "payment",
      title: "Payment",
      amount: 3000,
      splitMode: "exact",
      shares: [
        { personId: "t", paid: 3000, owed: 0 },
        { personId: "m", paid: 0, owed: 3000 },
      ],
    };
    expect(texts.added(payment)).toBe("recorded that Toomas paid Mari €30.00");
    expect(texts.deleted(payment)).toBe(
      "deleted the payment Toomas paid Mari €30.00",
    );
  });

  it("lists only what changed, in group order", () => {
    expect(texts.changes(dinner, { ...dinner })).toEqual([]);
    const after: EntrySnapshot = {
      ...dinner,
      amount: 9900,
      splitMode: "exact",
      note: "With tip",
      shares: [
        { personId: "m", paid: 9900, owed: 3000 },
        { personId: "j", paid: 0, owed: 3000 },
        { personId: "t", paid: 0, owed: 3900 },
      ],
    };
    expect(texts.changes(dinner, after)).toEqual([
      "amount €90.00 → €99.00",
      "split equally → by amounts",
      "Toomas's share €30.00 → €39.00",
      "note changed",
    ]);
  });

  it("names who joined or left an equal split instead of every share", () => {
    const after: EntrySnapshot = {
      ...dinner,
      amount: 10000,
      shares: [
        { personId: "m", paid: 10000, owed: 5000 },
        { personId: "j", paid: 0, owed: 5000 },
        { personId: "t", paid: 0, owed: 0 },
      ],
    };
    expect(texts.changes(dinner, after)).toEqual([
      "amount €90.00 → €100.00",
      "Toomas left the split",
    ]);
  });
});
