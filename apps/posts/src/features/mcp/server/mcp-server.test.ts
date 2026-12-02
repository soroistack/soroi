import { randomUUID } from "node:crypto";
import type { RelayClaims } from "@soroi/mcp";
import { signRelayToken } from "@soroi/mcp";
import { afterAll, describe, expect, it } from "vitest";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { pool } from "~/platform/db";
import { env } from "~/platform/env";

// Account sends tools/list and tools/call as the first request, without initialize.
function rpc(method: string, params: Record<string, unknown>, token?: string) {
  return handleMcpRequest(
    new Request("http://posts.soroi.localhost/mcp", {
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
    app: "posts",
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

afterAll(async () => {
  await pool.end();
});

describe("MCP over the Soroi relay", () => {
  it("lists all tools for write access without initialize", async () => {
    const token = signRelayToken(env.AUTH_SECRET, claims("write"));
    const names = await toolNames(await rpc("tools/list", {}, token));
    expect(names).toContain("list_posts");
    expect(names).toContain("create_post");
  });

  it("hides and refuses the write tools for read access", async () => {
    const token = signRelayToken(env.AUTH_SECRET, claims("read"));
    const names = await toolNames(await rpc("tools/list", {}, token));
    expect(names).toContain("list_posts");
    expect(names).not.toContain("create_post");
    expect(names).not.toContain("save_language");

    const call = await rpc(
      "tools/call",
      { name: "delete_design", arguments: { design_id: randomUUID() } },
      token,
    );
    const body = (await call.json()) as {
      error?: unknown;
      result?: { isError?: boolean };
    };
    expect(body.error ?? body.result?.isError).toBeTruthy();
  });

  it("answers a tool call as the first request", async () => {
    const token = signRelayToken(env.AUTH_SECRET, claims("read"));
    const response = await rpc(
      "tools/call",
      { name: "list_posts", arguments: {} },
      token,
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      result: { content: { text: string }[] };
    };
    expect(body.result.content[0]?.text).toContain("No posts yet.");
  });

  it("refuses a call without a relay token or with another app's token", async () => {
    expect((await rpc("tools/list", {})).status).toBe(401);
    const other = signRelayToken(env.AUTH_SECRET, {
      ...claims("write"),
      app: "design",
    });
    expect((await rpc("tools/list", {}, other)).status).toBe(401);
    const forged = signRelayToken(
      "another-secret-that-is-long-enough-0123456789",
      claims("write"),
    );
    expect((await rpc("tools/list", {}, forged)).status).toBe(401);
  });
});
