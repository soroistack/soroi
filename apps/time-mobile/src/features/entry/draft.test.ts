import { describe, expect, it } from "vitest";
import {
  addDays,
  formatHours,
  formatTimer,
  mondayOf,
  parseClock,
  weekLabel,
} from "~/features/clock/clock";
import { draftOf } from "~/features/entry/draft";

const noon = new Date(2026, 11, 8, 12, 0).getTime();
const form = {
  description: " Call ",
  projectId: null,
  day: "2026-12-08",
  start: "9:30",
  end: "1045",
};

describe("clock", () => {
  it("reads clock times", () => {
    expect(parseClock("09:30")).toBe(570);
    expect(parseClock("930")).toBe(570);
    expect(parseClock("24:00")).toBeNull();
    expect(parseClock("half past")).toBeNull();
  });

  it("counts weeks from Monday", () => {
    expect(mondayOf("2026-12-13")).toBe("2026-12-07");
    expect(mondayOf("2026-12-07")).toBe("2026-12-07");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(weekLabel("2026-12-28")).toBe("28 Dec – 3 Jan");
  });

  it("formats lengths", () => {
    expect(formatHours(65 * 60_000)).toBe("1:05");
    expect(formatTimer(3_909_000)).toBe("1:05:09");
  });
});

describe("draftOf", () => {
  it("turns a form into local instants", () => {
    const result = draftOf(form, false, noon);
    expect(result).toEqual({
      draft: {
        description: "Call",
        projectId: null,
        startedAt: new Date(2026, 11, 8, 9, 30).toISOString(),
        endedAt: new Date(2026, 11, 8, 10, 45).toISOString(),
      },
    });
  });

  it("runs past midnight when the end is before the start", () => {
    const result = draftOf(
      { ...form, day: "2026-12-06", start: "22:00", end: "01:00" },
      false,
      noon,
    );
    expect("draft" in result && result.draft.endedAt).toBe(
      new Date(2026, 11, 7, 1, 0).toISOString(),
    );
  });

  it("keeps a running timer running without an end", () => {
    const result = draftOf({ ...form, end: "" }, true, noon);
    expect("draft" in result && result.draft.endedAt).toBeNull();
  });

  it("refuses broken and future times", () => {
    expect(draftOf({ ...form, start: "x" }, false, noon)).toEqual({
      error: "Write the start like 09:30.",
    });
    expect(draftOf({ ...form, end: "13:00" }, false, noon)).toEqual({
      error: "The end is in the future.",
    });
  });
});
