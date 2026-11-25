import { describe, expect, test } from "vitest";
import { utcDay, visitorId } from "~/features/ingest/server/visitor-id";

describe("visitorId", () => {
  test("is stable for the same salt, site, address and browser", () => {
    const a = visitorId("salt", "site", "1.2.3.4", "UA");
    expect(a).toBe(visitorId("salt", "site", "1.2.3.4", "UA"));
    expect(a).toHaveLength(22);
  });

  test("changes with the salt and the site", () => {
    const a = visitorId("salt", "site", "1.2.3.4", "UA");
    expect(visitorId("other", "site", "1.2.3.4", "UA")).not.toBe(a);
    expect(visitorId("salt", "site-2", "1.2.3.4", "UA")).not.toBe(a);
  });
});

test("utcDay uses the UTC date", () => {
  expect(utcDay(new Date("2026-11-25T23:30:00-02:00"))).toBe("2026-11-26");
});
