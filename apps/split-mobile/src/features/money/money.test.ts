import { describe, expect, it } from "vitest";
import { formatMoney, parseAmount, parseWeight } from "~/features/money/amount";
import { balancesOf, settlePlan } from "~/features/money/settle";
import { checkPayers, divide, splitOwed } from "~/features/money/split";

describe("parseAmount", () => {
  it.each([
    ["12.50", 1250],
    ["12,50", 1250],
    ["12", 1200],
    ["0.5", 50],
    ["1 234,56", 123456],
    ["1,234.56", 123456],
    ["1.234,56", 123456],
    ["8.40+3.10", 1150],
    [" 7 ", 700],
  ])("reads %s", (text, minor) => {
    expect(parseAmount(text, "EUR")).toBe(minor);
  });

  it.each(["", "abc", "0", "-5", "1.2.3,4.5,6", "+", "12..5"])(
    "refuses %s",
    (text) => {
      expect(parseAmount(text, "EUR")).toBeNull();
    },
  );

  it("uses the minor unit of the currency", () => {
    expect(parseAmount("1500", "JPY")).toBe(1500);
    expect(formatMoney(1500, "JPY")).toBe("¥1,500");
    expect(formatMoney(123456, "EUR")).toBe("€1,234.56");
  });

  it("reads weights", () => {
    expect(parseWeight("33,3333")).toBe(33.3333);
    expect(parseWeight("-1")).toBeNull();
  });
});

describe("divide", () => {
  it("gives the extra cents to the earliest people", () => {
    expect(divide(1000, [1, 1, 1])).toEqual([334, 333, 333]);
    expect(divide(1001, [1, 1, 1])).toEqual([334, 334, 333]);
  });

  it("always adds up to the total", () => {
    for (const total of [1, 7, 999, 123457, 99999999]) {
      const parts = divide(total, [33.3333, 33.3333, 33.3334, 0.5]);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
    }
  });

  it("gives the leftover to the largest fraction", () => {
    expect(divide(100, [2, 1])).toEqual([67, 33]);
  });
});

describe("splitOwed", () => {
  const ids = ["a", "b", "c"];
  const parts = (values: number[]) =>
    values.map((value, i) => ({ personId: ids[i]!, value }));

  it("splits equally", () => {
    const result = splitOwed(1000, "equal", parts([0, 0, 0]));
    expect(result).toEqual({
      ok: true,
      owed: [
        { personId: "a", owed: 334 },
        { personId: "b", owed: 333 },
        { personId: "c", owed: 333 },
      ],
    });
  });

  it("checks exact amounts", () => {
    expect(splitOwed(1000, "exact", parts([500, 400])).ok).toBe(false);
    expect(splitOwed(1000, "exact", parts([600, 400])).ok).toBe(true);
  });

  it("checks percentages", () => {
    expect(splitOwed(1000, "percent", parts([50, 40])).ok).toBe(false);
    const result = splitOwed(1000, "percent", parts([50, 25, 25]));
    expect(result.ok && result.owed.map((row) => row.owed)).toEqual([
      500, 250, 250,
    ]);
  });

  it("splits by shares", () => {
    const result = splitOwed(900, "shares", parts([2, 1, 0]));
    expect(result.ok && result.owed.map((row) => row.owed)).toEqual([
      600, 300, 0,
    ]);
    expect(splitOwed(900, "shares", parts([0, 0])).ok).toBe(false);
  });

  it("refuses doubles and empty splits", () => {
    expect(splitOwed(100, "equal", []).ok).toBe(false);
    expect(
      splitOwed(100, "equal", [
        { personId: "a", value: 1 },
        { personId: "a", value: 1 },
      ]).ok,
    ).toBe(false);
  });
});

describe("checkPayers", () => {
  it("needs the paid amounts to add up", () => {
    expect(checkPayers(1000, [{ personId: "a", paid: 1000 }])).toBeNull();
    expect(checkPayers(1000, [{ personId: "a", paid: 900 }])).toMatch(/add up/);
    expect(checkPayers(1000, [])).toMatch(/who paid/);
  });
});

describe("settlePlan", () => {
  it("evens out everyone with few transfers", () => {
    const balances = balancesOf(
      ["mari", "jaan", "liis", "toomas"],
      [
        { personId: "mari", paid: 9000, owed: 3000 },
        { personId: "jaan", paid: 0, owed: 3000 },
        { personId: "liis", paid: 0, owed: 3000 },
        { personId: "toomas", paid: 1000, owed: 1000 },
      ],
    );
    expect(balances.find((b) => b.personId === "toomas")!.net).toBe(0);
    const plan = settlePlan(balances);
    expect(plan).toEqual([
      { from: "jaan", to: "mari", amount: 3000 },
      { from: "liis", to: "mari", amount: 3000 },
    ]);
  });

  it("nets out after the plan is paid", () => {
    const balances = [
      { personId: "a", net: 700 },
      { personId: "b", net: -250 },
      { personId: "c", net: -300 },
      { personId: "d", net: 100 },
      { personId: "e", net: -250 },
    ];
    const plan = settlePlan(balances);
    expect(plan.length).toBeLessThanOrEqual(4);
    const after = new Map(balances.map((b) => [b.personId, b.net]));
    for (const move of plan) {
      after.set(move.from, after.get(move.from)! + move.amount);
      after.set(move.to, after.get(move.to)! - move.amount);
    }
    expect([...after.values()].every((value) => value === 0)).toBe(true);
  });
});
