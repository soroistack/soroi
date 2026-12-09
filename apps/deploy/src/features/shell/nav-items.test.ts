import type { MessageKey } from "~/features/i18n/messages";
import { describe, expect, it } from "vitest";
import { paletteCommands } from "~/features/command-palette/commands";
import { createTranslator } from "~/features/i18n/translator";
import {
  readAdvancedOpen,
  writeAdvancedOpen,
} from "~/features/shell/advanced-nav-state";
import {
  isNavItemActive,
  NAV_ITEMS,
  navItemsIn,
} from "~/features/shell/nav-items";

const en = createTranslator("en");
const labels = (items: { label: MessageKey }[]) =>
  items.map((item) => en(item.label));

describe("nav items", () => {
  const servers = NAV_ITEMS.find((item) => item.to === "/servers");
  const home = NAV_ITEMS.find((item) => item.to === "/");
  const domains = NAV_ITEMS.find((item) => item.to === "/domains");

  it("marks a section active on its nested pages", () => {
    if (!servers || !home || !domains) throw new Error("Missing nav items");
    expect(isNavItemActive(servers, "/servers/abc")).toBe(true);
    expect(isNavItemActive(servers, "/servers-old")).toBe(false);
    expect(isNavItemActive(home, "/servers")).toBe(false);
    expect(isNavItemActive(home, "/")).toBe(true);
    expect(isNavItemActive(domains, "/domains-old")).toBe(false);
  });

  it("keeps the main nav short and moves the building blocks to Advanced", () => {
    expect(labels(navItemsIn("main"))).toEqual([
      "Home",
      "Apps",
      "Servers",
      "Databases",
      "Domains",
      "Approvals",
    ]);
    expect(labels(navItemsIn("advanced"))).toEqual([
      "SSH keys",
      "Firewalls",
      "Vulnerabilities",
      "Buckets",
    ]);
    expect(labels(navItemsIn("account"))).toEqual([
      "Costs",
      "Audit log",
      "Settings",
    ]);
    expect(labels(NAV_ITEMS.filter((item) => item.mobilePrimary))).toEqual([
      "Home",
      "Apps",
      "Servers",
      "Databases",
    ]);
  });

  it("has unique targets and command IDs, and the palette reaches every page", () => {
    const targets = NAV_ITEMS.map((item) => item.to);
    expect(new Set(targets).size).toBe(targets.length);
    const ids = paletteCommands(createTranslator("en")).map(
      (command) => command.id,
    );
    expect(new Set(ids).size).toBe(ids.length);
    for (const target of targets) {
      expect(ids).toContain(`nav:${target}`);
    }
  });

  it("falls back to collapsed when storage is not available", () => {
    expect(readAdvancedOpen("user-1")).toBe(false);
    expect(() => writeAdvancedOpen("user-1", true)).not.toThrow();
  });
});
