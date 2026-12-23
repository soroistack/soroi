import { describe, expect, it } from "vitest";
import { currentStatus, isActive } from "~/features/incidents/statuses";

const window = {
  kind: "maintenance",
  status: "scheduled",
  startsAt: new Date("2026-12-10T02:00:00Z"),
  endsAt: new Date("2026-12-10T03:00:00Z"),
};

describe("currentStatus", () => {
  it("follows the maintenance window", () => {
    expect(currentStatus(window, new Date("2026-12-10T01:59:00Z"))).toBe(
      "scheduled",
    );
    expect(currentStatus(window, new Date("2026-12-10T02:30:00Z"))).toBe(
      "in_progress",
    );
    expect(currentStatus(window, new Date("2026-12-10T03:00:00Z"))).toBe(
      "completed",
    );
  });

  it("ends maintenance early when an update says completed", () => {
    const done = { ...window, status: "completed" };
    expect(currentStatus(done, new Date("2026-12-10T02:30:00Z"))).toBe(
      "completed",
    );
    expect(isActive(done, new Date("2026-12-10T02:30:00Z"))).toBe(false);
  });

  it("keeps an incident open until it is resolved", () => {
    const open = { ...window, kind: "incident", status: "monitoring" };
    expect(isActive(open, new Date("2027-01-01T00:00:00Z"))).toBe(true);
  });
});
