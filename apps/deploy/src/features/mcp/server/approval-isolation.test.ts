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

// Only a person approves or rejects plans, in the Deploy UI. CI tokens are made there too.
// app_connect_ci makes an app's deploy token, but only GitHub receives it (apps/server/operations.ts).
describe("MCP never approves, rejects or makes CI tokens", () => {
  it("import no approve, reject or CI token code", () => {
    const offenders = sourceFiles("src/features/mcp").filter((path) =>
      /\b(approvePlan|rejectPlan|decidePlans|approveMany|rejectMany|createCiToken|setCiTokenApps|createDeployToken)\b|apps\/server\/ci-tokens/.test(
        readFileSync(path, "utf8"),
      ),
    );
    expect(offenders).toEqual([]);
  });

  it("offer no tool that approves, rejects or makes a token", () => {
    const names = buildTools(operationRegistry, registeredTools).map(
      (tool) => tool.name,
    );
    expect(
      names.filter(
        (name) =>
          /approve|reject|decide|token/.test(name) &&
          name !== "execute_approved_plan",
      ),
    ).toEqual([]);
  });
});
