import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildTools,
  registeredTools,
} from "~/features/mcp/server/tool-registry";
import { operationRegistry } from "~/features/operations/server/registry";

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry) && !entry.includes(".test.") ? [path] : [];
  });
}

// The superadmin panel is for the owner in the browser only. Agents and the assistant never see it.
describe("MCP and the assistant never reach the superadmin panel", () => {
  it("imports no admin code and no platform-wide reads", () => {
    const offenders = ["src/features/mcp", "src/features/assistant"]
      .flatMap((dir) => sourceFiles(dir))
      .filter((path) =>
        /features\/admin|operatorCan|operatorProcedure|getPlatformOverview|listPlatformAuditEvents|searchAllWorkspaces|getPlatformBillingOverview/.test(
          readFileSync(path, "utf8"),
        ),
      );
    expect(offenders).toEqual([]);
  });

  it("offers no operator-only operation as a tool", () => {
    const names = buildTools(operationRegistry, registeredTools).map(
      (tool) => tool.name,
    );
    expect(names).not.toContain("domain_suspend");
    expect(
      names.filter((name) => /admin|operator|superadmin/.test(name)),
    ).toEqual([]);
    expect(operationRegistry.get("domain.suspend")?.hiddenFromTools).toBe(true);
  });
});
