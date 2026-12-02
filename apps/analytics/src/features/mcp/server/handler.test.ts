import { randomUUID } from "node:crypto";
import type { RelayClaims } from "@soroi/mcp";
import { signRelayToken } from "@soroi/mcp";
import { describe, expect, test, vi } from "vitest";

// The env module reads process.env on import. These calls never reach the database.
const secret = vi.hoisted(() => {
  const value = "test-only-secret-that-is-at-least-32-characters";
  process.env.AUTH_SECRET = value;
  process.env.DATABASE_URL ??= "postgres://localhost:5432/unused";
  process.env.IDENTITY_DATABASE_URL ??= "postgres://localhost:5432/unused";
  return value;
});

const { handleMcp } = await import("~/features/mcp/server/handler");

// Account sends tools/list and tools/call as the first request, without initialize.
function rpc(method: string, params: Record<string, unknown>, token?: string) {
  return handleMcp(
    new Request("http://analytics.soroi.localhost/mcp", {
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

function claims(access: "read" | "write"): RelayClaims {
  return {
    app: "analytics",
    userId: randomUUID(),
    workspaceId: randomUUID(),
    access,
    connectionId: randomUUID(),
    clientName: "Claude Code",
  };
}

async function toolNames(response: Response) {
  expect(response.status).toBe(200);
  const body = (await response.json()) as {
    result: { tools: { name: string }[] };
  };
  return body.result.tools.map((tool) => tool.name);
}

interface CallBody {
  result: { isError: boolean; content: { text: string }[] };
}

describe("MCP over the Soroi relay", () => {
  test("lists all tools for write access without initialize", async () => {
    const token = signRelayToken(secret, claims("write"));
    const names = await toolNames(await rpc("tools/list", {}, token));
    expect(names).toEqual(
      expect.arrayContaining(["list_apps", "link_app", "update_app"]),
    );
  });

  test("hides and refuses the write tools for read access", async () => {
    const token = signRelayToken(secret, claims("read"));
    const names = await toolNames(await rpc("tools/list", {}, token));
    expect(names).toContain("get_overview");
    expect(names).not.toContain("link_app");
    expect(names).not.toContain("update_app");

    const call = await rpc(
      "tools/call",
      { name: "link_app", arguments: { domain: "shop.ee" } },
      token,
    );
    const body = (await call.json()) as CallBody;
    expect(body.result.isError).toBe(true);
    expect(body.result.content[0]?.text).toContain("read access");
  });

  test("answers a tool call as the first request", async () => {
    const token = signRelayToken(secret, claims("read"));
    // Bad arguments fail in the tool input check, before any database call.
    const call = await rpc(
      "tools/call",
      { name: "get_app_stats", arguments: { app: "" } },
      token,
    );
    expect(call.status).toBe(200);
    const body = (await call.json()) as CallBody;
    expect(body.result.isError).toBe(true);
  });

  test("refuses a call without a relay token or with another app's token", async () => {
    expect((await rpc("tools/list", {})).status).toBe(401);
    const other = signRelayToken(secret, { ...claims("write"), app: "posts" });
    expect((await rpc("tools/list", {}, other)).status).toBe(401);
    const forged = signRelayToken(
      "another-secret-that-is-long-enough-0123456789",
      claims("write"),
    );
    expect((await rpc("tools/list", {}, forged)).status).toBe(401);
  });
});
