import { randomUUID } from "node:crypto";
import type { RelayClaims } from "@soroi/mcp";
import { signRelayToken } from "@soroi/mcp";
import { describe, expect, it } from "vitest";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { env } from "~/platform/env";

// Account sends tools/list and tools/call as the first request, without initialize.
function rpc(method: string, params: Record<string, unknown>, token?: string) {
  return handleMcpRequest(
    new Request("http://map.soroi.localhost/mcp", {
      method: "POST",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": "2025-06-18",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  );
}

function claims(access: "read" | "write", app: "map" | "notes" = "map") {
  return {
    app,
    userId: randomUUID(),
    workspaceId: randomUUID(),
    access,
    connectionId: randomUUID(),
    clientName: "Claude Code",
  } satisfies RelayClaims;
}

describe("Map MCP", () => {
  it("lists the search and route tools with read access", async () => {
    const token = signRelayToken(env.AUTH_SECRET, claims("read"));
    const response = await rpc("tools/list", {}, token);
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      result: { tools: { name: string }[] };
    };
    expect(body.result.tools.map((tool) => tool.name)).toEqual([
      "search_places",
      "plan_route",
    ]);
  });

  it("refuses a token made for another app", async () => {
    const token = signRelayToken(env.AUTH_SECRET, claims("read", "notes"));
    const response = await rpc("tools/list", {}, token);
    expect(response.status).toBe(401);
  });
});
