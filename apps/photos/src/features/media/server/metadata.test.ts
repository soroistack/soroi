import { describe, expect, it } from "vitest";
import { wallClockOf } from "~/features/media/dates";
import { parseIso6709 } from "~/features/media/server/metadata";
import { parseRange } from "~/features/media/server/range";

describe("wallClockOf", () => {
  it("keeps the wall clock of EXIF and QuickTime dates", () => {
    expect(wallClockOf("2024:07:15 14:03:22")).toBe("2024-07-15 14:03:22");
    expect(wallClockOf("2021-08-01T18:30:00+0300")).toBe("2021-08-01 18:30:00");
  });

  it("drops empty camera dates", () => {
    expect(wallClockOf("0000:00:00 00:00:00")).toBeNull();
    expect(wallClockOf("")).toBeNull();
    expect(wallClockOf(42)).toBeNull();
  });
});

describe("parseIso6709", () => {
  it("reads phone video locations", () => {
    expect(parseIso6709("+59.4370+024.7536+030.000/")).toEqual({
      latitude: 59.437,
      longitude: 24.7536,
    });
    expect(parseIso6709("-33.8688+151.2093/")).toEqual({
      latitude: -33.8688,
      longitude: 151.2093,
    });
  });

  it("ignores 0,0 and garbage", () => {
    expect(parseIso6709("+00.0000+000.0000/")).toBeNull();
    expect(parseIso6709("nowhere")).toBeNull();
  });
});

describe("parseRange", () => {
  it("reads open, closed and suffix ranges", () => {
    expect(parseRange("bytes=0-", 100)).toEqual({ start: 0, end: 99 });
    expect(parseRange("bytes=10-19", 100)).toEqual({ start: 10, end: 19 });
    expect(parseRange("bytes=-10", 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange("bytes=50-500", 100)).toEqual({ start: 50, end: 99 });
  });

  it("refuses ranges past the end and ignores other units", () => {
    expect(parseRange("bytes=200-", 100)).toBe("invalid");
    expect(parseRange("items=0-1", 100)).toBeNull();
    expect(parseRange(null, 100)).toBeNull();
  });
});
