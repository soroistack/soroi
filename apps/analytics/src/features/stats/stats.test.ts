import type { OverviewRow } from "~/features/stats/stats";
import { describe, expect, test } from "vitest";
import {
  changeOf,
  dayKeys,
  moverOf,
  indexSeries,
  sortRows,
  summarizeTrend,
  totalsOf,
} from "~/features/stats/stats";

function filled(length: number, value: number) {
  return Array.from({ length }, () => value);
}

test("dayKeys ends with today in UTC", () => {
  expect(dayKeys(new Date("2026-11-25T23:59:00Z"), 3)).toEqual([
    "2026-11-23",
    "2026-11-24",
    "2026-11-25",
  ]);
});

describe("changeOf", () => {
  test("gives the change as a fraction", () => {
    expect(changeOf(150, 100)).toBe(0.5);
    expect(changeOf(50, 100)).toBe(-0.5);
  });

  test("has no change to show without a previous week", () => {
    expect(changeOf(10, 0)).toBeNull();
    expect(changeOf(0, 0)).toBe(0);
  });
});

describe("moverOf", () => {
  test("marks big moves", () => {
    expect(moverOf(140, 100)).toBe("up");
    expect(moverOf(60, 100)).toBe("down");
    expect(moverOf(110, 100)).toBeNull();
  });

  test("ignores tiny apps", () => {
    expect(moverOf(8, 4)).toBeNull();
  });
});

test("summarizeTrend splits 14 days into two weeks", () => {
  const daily = [...filled(7, 10), ...filled(6, 20), 30];
  expect(summarizeTrend(daily)).toEqual({
    today: 30,
    current: 150,
    previous: 70,
    change: 80 / 70,
    mover: "up",
  });
});

function row(overrides: Partial<OverviewRow>): OverviewRow {
  return {
    id: overrides.name ?? "a",
    name: "a",
    domain: "a.ee",
    tag: "",
    live: 0,
    daily: filled(14, 0),
    today: 0,
    current: 0,
    previous: 0,
    change: 0,
    mover: null,
    ...overrides,
  };
}

describe("sortRows", () => {
  const rows = [
    row({ name: "b", current: 10, change: 0.5 }),
    row({ name: "a", current: 30, change: -0.2 }),
    row({ name: "c", current: 5, change: null }),
  ];

  test("sorts by visitors, change or name", () => {
    expect(sortRows(rows, "visitors").map((r) => r.name)).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(sortRows(rows, "change").map((r) => r.name)).toEqual([
      "c",
      "b",
      "a",
    ]);
    expect(sortRows(rows, "name").map((r) => r.name)).toEqual(["a", "b", "c"]);
  });
});

test("totalsOf adds the apps day by day", () => {
  const totals = totalsOf([
    row({ daily: filled(14, 1), live: 2 }),
    row({ daily: filled(14, 2), live: 1 }),
  ]);
  expect(totals.daily[0]).toBe(3);
  expect(totals.current).toBe(21);
  expect(totals.live).toBe(3);
});

describe("indexSeries", () => {
  test("scales each day against the series average", () => {
    expect(indexSeries([50, 100, 150])).toEqual([50, 100, 150]);
    expect(indexSeries([5, 10, 15])).toEqual([50, 100, 150]);
  });

  test("keeps an empty series flat", () => {
    expect(indexSeries([0, 0])).toEqual([0, 0]);
  });
});
