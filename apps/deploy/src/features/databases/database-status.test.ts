import { describe, expect, it } from "vitest";
import {
  databaseKindLabel,
  databaseStatusView,
} from "~/features/databases/database-status";
import { DATABASE_STATUSES } from "~/features/databases/databases";
import { createTranslator } from "~/features/i18n/translator";

const en = createTranslator("en");

describe("databaseStatusView", () => {
  it("uses plain words", () => {
    const label = (status: Parameters<typeof databaseStatusView>[0]) =>
      en(databaseStatusView(status).labelKey);
    expect(databaseStatusView("available").dot).toBe("running");
    expect(label("available")).toBe("Running");
    expect(label("provisioning")).toBe("Starting up");
    expect(label("restoring")).toBe("Restoring");
    expect(databaseStatusView("degraded").dot).toBe("error");
    expect(label("degraded")).toBe("Needs attention");
    expect(label("failed")).toBe("Needs attention");
  });

  it("covers every status", () => {
    for (const status of DATABASE_STATUSES) {
      expect(en(databaseStatusView(status).labelKey)).not.toBe("");
    }
  });
});

describe("databaseKindLabel", () => {
  it("names the preset", () => {
    expect(databaseKindLabel(en, "17", "cx23")).toBe("Postgres 17 · Small");
    expect(databaseKindLabel(en, "16", "cx53")).toBe(
      "Postgres 16 · Extra large",
    );
  });

  it("shows the type code outside the presets", () => {
    expect(databaseKindLabel(en, "17", "cpx31")).toBe("Postgres 17 · CPX31");
  });
});
