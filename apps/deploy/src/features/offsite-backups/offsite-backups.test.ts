import { describe, expect, it } from "vitest";
import {
  appCopyKey,
  dokkrCopyKey,
  nightStart,
} from "~/features/offsite-backups/offsite-backups";

describe("locked copy schedule", () => {
  it("counts a night from 01:00 UTC to the next 01:00", () => {
    expect(nightStart(new Date("2030-01-15T01:00:00Z")).toISOString()).toBe(
      "2030-01-15T01:00:00.000Z",
    );
    expect(nightStart(new Date("2030-01-15T23:59:00Z")).toISOString()).toBe(
      "2030-01-15T01:00:00.000Z",
    );
    expect(nightStart(new Date("2030-01-16T00:30:00Z")).toISOString()).toBe(
      "2030-01-15T01:00:00.000Z",
    );
  });

  it("names copies by server, database and minute", () => {
    const now = new Date("2030-01-15T01:30:59Z");
    expect(appCopyKey("s1", "shop", now)).toBe(
      "postgres/s1/shop/2030-01-15T0130.dump.gpg",
    );
    expect(dokkrCopyKey(now)).toBe("dokkr/2030-01-15T0130.dump.gpg");
  });
});
