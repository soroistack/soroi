import { describe, expect, it } from "vitest";
import { parseTypedDate, parseTypedTime } from "~/features/fields/typed-input";

describe("parseTypedDate", () => {
  it("reads the day first", () => {
    expect(parseTypedDate("24.12.2026", 2030)).toBe("2026-12-24");
    expect(parseTypedDate("1.2.2027", 2030)).toBe("2027-02-01");
    expect(parseTypedDate("05/03/27", 2030)).toBe("2027-03-05");
    expect(parseTypedDate("2026-12-24", 2030)).toBe("2026-12-24");
  });

  it("takes the given year when the year is left out", () => {
    expect(parseTypedDate("24.12", 2026)).toBe("2026-12-24");
    expect(parseTypedDate("24.12.", 2026)).toBe("2026-12-24");
  });

  it("refuses dates that do not exist", () => {
    expect(parseTypedDate("31.02.2026", 2026)).toBeNull();
    expect(parseTypedDate("12/31/2026", 2026)).toBeNull();
    expect(parseTypedDate("tomorrow", 2026)).toBeNull();
  });
});

describe("parseTypedTime", () => {
  it("reads 24-hour times", () => {
    expect(parseTypedTime("9")).toBe("09:00");
    expect(parseTypedTime("930")).toBe("09:30");
    expect(parseTypedTime("21.30")).toBe("21:30");
    expect(parseTypedTime("00:05")).toBe("00:05");
  });

  it("reads AM and PM", () => {
    expect(parseTypedTime("9pm")).toBe("21:00");
    expect(parseTypedTime("9:30 PM")).toBe("21:30");
    expect(parseTypedTime("12am")).toBe("00:00");
    expect(parseTypedTime("12 pm")).toBe("12:00");
  });

  it("refuses times that do not exist", () => {
    expect(parseTypedTime("24:00")).toBeNull();
    expect(parseTypedTime("9:75")).toBeNull();
    expect(parseTypedTime("13pm")).toBeNull();
    expect(parseTypedTime("noon")).toBeNull();
  });
});
