import { describe, expect, it } from "vitest";
import { viewDays } from "~/features/views/days";
import {
  coversDay,
  placeColumns,
  placeLanes,
  timedSegments,
} from "~/features/views/layout";

const event = (start: string, end: string, allDay = false) => ({
  id: start,
  calendarId: "c",
  kind: "event" as const,
  title: "x",
  seriesStart: new Date(start),
  start: new Date(start),
  end: new Date(end),
  allDay,
  location: "",
});

describe("viewDays", () => {
  it("starts weeks on Monday and covers whole weeks of a month", () => {
    expect(viewDays("week", "2026-12-03")).toEqual({
      start: "2026-11-30",
      end: "2026-12-07",
    });
    expect(viewDays("month", "2026-12-15")).toEqual({
      start: "2026-11-30",
      end: "2027-01-04",
    });
    expect(viewDays("day", "2026-12-03")).toEqual({
      start: "2026-12-03",
      end: "2026-12-04",
    });
  });
});

describe("timedSegments", () => {
  it("cuts an event over midnight into one part per day", () => {
    const night = event("2026-12-03T20:00:00Z", "2026-12-04T02:00:00Z");
    expect(timedSegments([night], "2026-12-03", "UTC")).toMatchObject([
      { top: 1200, bottom: 1440 },
    ]);
    expect(timedSegments([night], "2026-12-04", "UTC")).toMatchObject([
      { top: 0, bottom: 120 },
    ]);
  });

  it("does not show an event that ends at midnight on the next day", () => {
    const evening = event("2026-12-03T22:00:00Z", "2026-12-04T00:00:00Z");
    expect(timedSegments([evening], "2026-12-04", "UTC")).toHaveLength(0);
  });
});

describe("coversDay", () => {
  it("treats the end of a whole-day event as exclusive", () => {
    const twoDays = event("2026-12-03T00:00:00Z", "2026-12-05T00:00:00Z", true);
    expect(
      ["2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"].map((day) =>
        coversDay(twoDays, day),
      ),
    ).toEqual([false, true, true, false]);
  });
});

describe("placeColumns", () => {
  it("puts overlapping items side by side and lone items full width", () => {
    const placed = placeColumns([
      { item: "a", top: 600, bottom: 660 },
      { item: "b", top: 630, bottom: 690 },
      { item: "c", top: 800, bottom: 860 },
    ]);
    expect(
      placed.map(({ item, column, columns }) => [item, column, columns]),
    ).toEqual([
      ["a", 0, 2],
      ["b", 1, 2],
      ["c", 0, 1],
    ]);
  });
});

describe("placeLanes", () => {
  it("keeps a multi-day item in one lane and fills the gaps beside it", () => {
    const days = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17"];
    const covers: Record<string, string[]> = {
      single: ["2026-12-14"],
      trip: ["2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16"],
      late: ["2026-12-16", "2026-12-17"],
    };
    const placed = placeLanes(["single", "trip", "late"], days, (item, day) =>
      covers[item]!.includes(day),
    );
    expect(
      placed.map(({ item, first, last, lane, goesOnBefore }) => [
        item,
        first,
        last,
        lane,
        goesOnBefore,
      ]),
    ).toEqual([
      ["trip", 0, 2, 0, true],
      ["single", 0, 0, 1, false],
      ["late", 2, 3, 1, false],
    ]);
  });

  it("puts pinned items in the top lanes, before longer bars", () => {
    const days = ["2026-12-14", "2026-12-15"];
    const covers: Record<string, string[]> = {
      trip: ["2026-12-14", "2026-12-15"],
      task: ["2026-12-15"],
    };
    const placed = placeLanes(
      ["trip", "task"],
      days,
      (item, day) => covers[item]!.includes(day),
      (item) => item === "task",
    );
    expect(placed.map(({ item, lane }) => [item, lane])).toEqual([
      ["task", 0],
      ["trip", 1],
    ]);
  });
});
