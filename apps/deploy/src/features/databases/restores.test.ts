import { describe, expect, it } from "vitest";
import { formatMoment, restoreNameFor } from "~/features/databases/restores";

describe("restoreNameFor", () => {
  it("adds -restore and counts up when taken", () => {
    expect(restoreNameFor("main", ["main"])).toBe("main-restore");
    expect(restoreNameFor("main", ["main", "main-restore"])).toBe(
      "main-restore-2",
    );
  });

  it("stays within 40 characters", () => {
    const name = restoreNameFor("a".repeat(40), []);
    expect(name.length).toBeLessThanOrEqual(40);
    expect(name.endsWith("-restore")).toBe(true);
  });
});

describe("formatMoment", () => {
  it("shows the time in UTC", () => {
    expect(formatMoment("2026-10-28T14:05:00Z")).toBe("Oct 28, 14:05 UTC");
  });
});
