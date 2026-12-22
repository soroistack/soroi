import type { Entry } from "~/features/sync/types";
import { describe, expect, it } from "vitest";
import {
  addDays,
  formatHours,
  formatTimer,
  mondayOf,
  parseClock,
  weekLabel,
} from "~/features/clock/clock";
import { changesOf, draftOf, formOf } from "~/features/entry/draft";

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
    expect(weekLabel("2026-12-28")).toBe("28 Dec to 3 Jan");
  });

  it("formats lengths", () => {
    expect(formatHours(65 * 60_000)).toBe("1:05");
    expect(formatTimer(3_909_000)).toBe("1:05:09");
  });
});

const entry = (startedAt: string, endedAt: string | null): Entry => ({
  id: "a",
  description: "Call",
  projectId: null,
  startedAt,
  endedAt,
  locked: false,
  updatedAt: "2026-12-08T08:00:00.000Z",
});

/** Opens an entry, changes the form and saves. */
function saved(item: Entry, changes: Partial<ReturnType<typeof formOf>>) {
  const opened = { entry: item, form: formOf(item) };
  const result = draftOf({ ...opened.form, ...changes }, opened, noon);
  if ("error" in result) throw new Error(result.error);
  return result;
}

describe("draftOf", () => {
  it("turns a form into local instants", () => {
    const result = draftOf(form, null, noon);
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
      null,
      noon,
    );
    expect("draft" in result && result.draft.endedAt).toBe(
      new Date(2026, 11, 7, 1, 0).toISOString(),
    );
  });

  it("keeps a running timer running without an end", () => {
    const running = entry("2026-12-08T07:30:12.000Z", null);
    const { draft } = saved(running, {});
    expect(draft.endedAt).toBeNull();
    expect(changesOf(running, draft)).toEqual({});
  });

  it("keeps the exact times of an entry when only the text changes", () => {
    const long = entry("2026-12-06T07:12:34.000Z", "2026-12-07T11:40:56.000Z");
    const { draft } = saved(long, { description: "Migration" });
    expect(changesOf(long, draft)).toEqual({ description: "Migration" });
  });

  it("sends only the time that changed", () => {
    const short = entry("2026-12-08T07:12:34.000Z", "2026-12-08T08:15:50.000Z");
    const start = saved(short, { start: "00:05" }).draft;
    expect(changesOf(short, start)).toEqual({
      startedAt: new Date(2026, 11, 8, 0, 5).toISOString(),
    });
    const sameMinute = saved(short, { end: formOf(short).start }).draft;
    expect(changesOf(short, sameMinute)).toEqual({ endedAt: short.startedAt });
  });

  it("refuses broken and future times", () => {
    expect(draftOf({ ...form, start: "x" }, null, noon)).toEqual({
      error: "Write the start like 09:30.",
    });
    expect(draftOf({ ...form, end: "13:00" }, null, noon)).toEqual({
      error: "The end is in the future.",
    });
  });
});
