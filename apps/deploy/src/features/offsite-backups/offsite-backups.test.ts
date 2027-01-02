import { describe, expect, it } from "vitest";
import {
  HOST_PROTOCOL_VERSION,
  MAX_DATA_COPY_BYTES_LIMIT,
} from "~/features/apps/host-protocol";
import {
  appCopyKey,
  DATA_COPY_HOST_PROTOCOL,
  DATA_COPY_MAX_BYTES,
  dataCopyKey,
  dokkrCopyKey,
  managedCopyKey,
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
    expect(managedCopyKey("d1", now)).toBe(
      "databases/d1/2030-01-15T0130.sql.gpg",
    );
    expect(dataCopyKey("s1", "errors", now)).toBe(
      "data/s1/errors/2030-01-15T0130.tar.gpg",
    );
  });

  it("sends folder copies only to agents that know the command, within one PUT", () => {
    expect(DATA_COPY_HOST_PROTOCOL).toBeLessThanOrEqual(HOST_PROTOCOL_VERSION);
    expect(DATA_COPY_MAX_BYTES).toBeLessThan(MAX_DATA_COPY_BYTES_LIMIT);
  });
});
