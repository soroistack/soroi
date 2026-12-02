import { describe, expect, it } from "vitest";
import { mcpAuditLabel, parseMcpAuditLabel } from "~/features/audit/audit";

describe("MCP audit labels", () => {
  it("carry the connection ID and the agent's name", () => {
    const label = mcpAuditLabel({
      tokenId: "c1",
      label: "Claude Code (laptop)",
    });
    expect(label).toBe("MCP token c1 (Claude Code (laptop))");
    expect(parseMcpAuditLabel(label)).toEqual({
      tokenId: "c1",
      agentName: "Claude Code (laptop)",
    });
  });

  it("read labels of old grants, which have no name", () => {
    expect(parseMcpAuditLabel(mcpAuditLabel({ tokenId: "g1" }))).toEqual({
      tokenId: "g1",
      agentName: null,
    });
    expect(parseMcpAuditLabel("Someone else")).toBeNull();
    expect(parseMcpAuditLabel(null)).toBeNull();
  });
});
