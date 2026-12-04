import { describe, expect, it } from "vitest";
import {
  addDays,
  isDate,
  lastOfMonth,
  localDate,
  localTime,
  mondayOf,
  zonedTime,
} from "~/features/clock/zone";

describe("zone", () => {
  it("turns a wall-clock time into an instant", () => {
    expect(
      zonedTime("2026-12-04", "09:30", "Europe/Tallinn").toISOString(),
    ).toBe("2026-12-04T07:30:00.000Z");
    expect(
      zonedTime("2026-07-04", "09:30", "Europe/Tallinn").toISOString(),
    ).toBe("2026-07-04T06:30:00.000Z");
  });

  it("handles the days the clocks change", () => {
    // 2026-03-29 03:00 jumps to 04:00 in Tallinn.
    expect(
      zonedTime("2026-03-29", "05:00", "Europe/Tallinn").toISOString(),
    ).toBe("2026-03-29T02:00:00.000Z");
    expect(
      zonedTime("2026-03-29", "00:00", "Europe/Tallinn").toISOString(),
    ).toBe("2026-03-28T22:00:00.000Z");
  });

  it("reads the local day and time of an instant", () => {
    const at = new Date("2026-12-31T22:30:00Z");
    expect(localDate(at, "Europe/Tallinn")).toBe("2027-01-01");
    expect(localTime(at, "Europe/Tallinn")).toBe("00:30");
    expect(localDate(at, "America/New_York")).toBe("2026-12-31");
  });

  it("finds the Monday of a week", () => {
    expect(mondayOf("2026-12-04")).toBe("2026-11-30");
    expect(mondayOf("2026-11-30")).toBe("2026-11-30");
    expect(mondayOf("2026-12-06")).toBe("2026-11-30");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(lastOfMonth("2028-02-10")).toBe("2028-02-29");
  });

  it("checks dates", () => {
    expect(isDate("2026-02-28")).toBe(true);
    expect(isDate("2026-02-30")).toBe(false);
    expect(isDate("2026-2-3")).toBe(false);
  });
});
