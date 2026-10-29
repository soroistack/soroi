import { describe, expect, it } from "vitest";
import { PALETTE_COMMANDS } from "~/features/command-palette/commands";
import { isNavItemActive, NAV_ITEMS } from "~/features/shell/nav-items";

describe("nav items", () => {
  const servers = NAV_ITEMS.find((item) => item.to === "/servers");
  const overview = NAV_ITEMS.find((item) => item.to === "/");

  it("marks a section active on its nested pages", () => {
    if (!servers || !overview) throw new Error("Missing nav items");
    expect(isNavItemActive(servers, "/servers/abc")).toBe(true);
    expect(isNavItemActive(servers, "/servers-old")).toBe(false);
    expect(isNavItemActive(overview, "/servers")).toBe(false);
    expect(isNavItemActive(overview, "/")).toBe(true);
  });

  it("has unique targets and command IDs", () => {
    const targets = NAV_ITEMS.map((item) => item.to);
    expect(new Set(targets).size).toBe(targets.length);
    const ids = PALETTE_COMMANDS.map((command) => command.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
