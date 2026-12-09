import { describe, expect, it } from "vitest";
import {
  databaseKindLabel,
  databaseStatusView,
  timeAgo,
} from "~/features/databases/database-status";
import { DATABASE_STATUSES } from "~/features/databases/databases";

describe("databaseStatusView", () => {
  it("uses plain words", () => {
    expect(databaseStatusView("available")).toEqual({
      dot: "running",
      label: "Running",
    });
    expect(databaseStatusView("provisioning").label).toBe("Starting up");
    expect(databaseStatusView("restoring").label).toBe("Restoring");
    expect(databaseStatusView("degraded")).toEqual({
      dot: "error",
      label: "Needs attention",
    });
    expect(databaseStatusView("failed").label).toBe("Needs attention");
  });

  it("covers every status", () => {
    for (const status of DATABASE_STATUSES) {
      expect(databaseStatusView(status).label).not.toBe("");
    }
  });
});

describe("databaseKindLabel", () => {
  it("names the preset", () => {
    expect(databaseKindLabel("17", "cx23")).toBe("Postgres 17 · Small");
    expect(databaseKindLabel("16", "cx53")).toBe("Postgres 16 · Extra large");
  });

  it("shows the type code outside the presets", () => {
    expect(databaseKindLabel("17", "cpx31")).toBe("Postgres 17 · CPX31");
  });
});

describe("timeAgo", () => {
  const now = new Date("2026-10-30T12:00:00Z");

  it("rounds down to the largest unit", () => {
    expect(timeAgo("2026-10-30T11:59:30Z", now)).toBe("just now");
    expect(timeAgo("2026-10-30T11:45:00Z", now)).toBe("15 min ago");
    expect(timeAgo("2026-10-30T09:30:00Z", now)).toBe("2 h ago");
    expect(timeAgo("2026-10-29T11:00:00Z", now)).toBe("1 day ago");
    expect(timeAgo("2026-10-27T12:00:00Z", now)).toBe("3 days ago");
  });

  it("treats future times as now", () => {
    expect(timeAgo("2026-10-30T12:05:00Z", now)).toBe("just now");
  });
});
