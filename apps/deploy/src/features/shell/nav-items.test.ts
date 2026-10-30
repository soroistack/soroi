import { describe, expect, it } from "vitest";
import { PALETTE_COMMANDS } from "~/features/command-palette/commands";
import {
  readAdvancedOpen,
  writeAdvancedOpen,
} from "~/features/shell/advanced-nav-state";
import {
  isNavItemActive,
  NAV_ITEMS,
  navItemsIn,
} from "~/features/shell/nav-items";

const labels = (items: { label: string }[]) => items.map((item) => item.label);

describe("nav items", () => {
  const servers = NAV_ITEMS.find((item) => item.to === "/servers");
  const home = NAV_ITEMS.find((item) => item.to === "/");
  const storage = NAV_ITEMS.find((item) => item.to === "/storage");

  it("marks a section active on its nested pages", () => {
    if (!servers || !home || !storage) throw new Error("Missing nav items");
    expect(isNavItemActive(servers, "/servers/abc")).toBe(true);
    expect(isNavItemActive(servers, "/servers-old")).toBe(false);
    expect(isNavItemActive(home, "/servers")).toBe(false);
    expect(isNavItemActive(home, "/")).toBe(true);
    expect(isNavItemActive(storage, "/storage-boxes")).toBe(false);
  });

  it("keeps the main nav short and moves the building blocks to Advanced", () => {
    expect(labels(navItemsIn("main"))).toEqual([
      "Home",
      "Apps",
      "Servers",
      "Databases",
      "Domains",
      "Storage",
      "Billing",
      "Approvals",
    ]);
    expect(labels(navItemsIn("advanced"))).toEqual([
      "SSH keys",
      "Volumes",
      "Snapshots",
      "Placement groups",
      "Networks",
      "Firewalls",
      "IPs",
      "Load balancers",
      "Certificates",
      "Storage boxes",
    ]);
    expect(labels(navItemsIn("account"))).toEqual([
      "Audit log",
      "Agents",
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
    const ids = PALETTE_COMMANDS.map((command) => command.id);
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
