import { describe, expect, it } from "vitest";
import { transferDomainTool } from "~/features/domains/server/mcp-tools";
import {
  buildTools,
  registeredTools,
} from "~/features/mcp/server/tool-registry";
import { operationRegistry } from "~/features/operations/server/registry";

describe("domain transfer for agents", () => {
  it("never runs domain.transfer_in as a tool and never takes an auth code", () => {
    const names = buildTools(operationRegistry, registeredTools).map(
      (tool) => tool.name,
    );
    expect(names).toContain("transfer_domain");
    expect(names).not.toContain("domain_transfer_in");
    expect(operationRegistry.get("domain.transfer_in")?.hiddenFromTools).toBe(
      true,
    );
    // Extra keys are dropped, so an auth code an agent sends goes nowhere.
    expect(
      transferDomainTool.input.parse({
        domain: "example.com",
        authCode: "secret",
      }),
    ).toEqual({ domain: "example.com" });
    expect(transferDomainTool.access).toBe("read");
    expect(transferDomainTool.description).toMatch(/Never ask the user/);
  });
});
