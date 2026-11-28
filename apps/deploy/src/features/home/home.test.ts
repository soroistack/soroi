import { describe, expect, it } from "vitest";
import { nextFreeName, setupDotStatus } from "~/features/home/home";

describe("home helpers", () => {
  it("picks the first free name", () => {
    expect(nextFreeName("web", [])).toBe("web-1");
    expect(nextFreeName("web", ["web-1", "web-2", "db-3"])).toBe("web-3");
  });

  it("maps each kind's states to a status dot", () => {
    expect(setupDotStatus("servers", "running")).toBe("running");
    expect(setupDotStatus("servers", "initializing")).toBe("starting");
    expect(setupDotStatus("databases", "available")).toBe("running");
    expect(setupDotStatus("databases", "provisioning")).toBe("starting");
    expect(setupDotStatus("domains", "pending_delegation")).toBe("starting");
    expect(setupDotStatus("storage", "failed")).toBe("error");
    expect(setupDotStatus("storage", "unknown")).toBe("off");
  });
});
