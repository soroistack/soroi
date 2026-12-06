import type { RelayClaims } from "@soroi/mcp";
import { signRelayToken } from "@soroi/mcp";
import { beforeEach, describe, expect, it } from "vitest";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { createPrototype } from "~/features/prototypes/server/service";
import { db } from "~/platform/db";
import { env } from "~/platform/env";
import { resetDatabase, seedPerson } from "~/platform/test-database";

// Account sends tools/list and tools/call as the first request, without initialize.
function rpc(method: string, params: Record<string, unknown>, token?: string) {
  return handleMcpRequest(
    new Request("http://design.soroi.localhost/mcp", {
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

async function claims(access: "read" | "write"): Promise<RelayClaims> {
  const { userId, workspaceId } = await seedPerson();
  await createPrototype(
    db,
    { title: "Bakery hero", brief: "" },
    userId,
    workspaceId,
  );
  return {
    app: "design",
    userId,
    workspaceId,
    access,
    connectionId: "6f1c8a52-1d7e-4a43-9a51-0f3c2b7d9e10",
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

describe("MCP over the Soroi relay", () => {
  beforeEach(resetDatabase);

  it("lists all tools for write access without initialize", async () => {
    const token = signRelayToken(env.AUTH_SECRET, await claims("write"));
    const names = await toolNames(await rpc("tools/list", {}, token));
    expect(names).toContain("list_prototypes");
    expect(names).toContain("add_options");
  });

  it("hides and refuses the write tools for read access", async () => {
    const token = signRelayToken(env.AUTH_SECRET, await claims("read"));
    const names = await toolNames(await rpc("tools/list", {}, token));
    expect(names).toContain("list_prototypes");
    expect(names).not.toContain("add_options");
    expect(names).not.toContain("create_prototype");

    const call = await rpc(
      "tools/call",
      { name: "create_prototype", arguments: { title: "Sneaky" } },
      token,
    );
    const body = (await call.json()) as {
      error?: unknown;
      result?: { isError?: boolean };
    };
    expect(body.error ?? body.result?.isError).toBeTruthy();
  });

  it("answers a tool call as the first request", async () => {
    const token = signRelayToken(env.AUTH_SECRET, await claims("read"));
    const response = await rpc(
      "tools/call",
      { name: "list_prototypes", arguments: {} },
      token,
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      result: { content: { text: string }[] };
    };
    expect(body.result.content[0]?.text).toContain("1 prototypes");
  });

  it("refuses a call without a relay token or with another app's token", async () => {
    const own = await claims("write");
    expect((await rpc("tools/list", {})).status).toBe(401);
    const other = signRelayToken(env.AUTH_SECRET, { ...own, app: "posts" });
    expect((await rpc("tools/list", {}, other)).status).toBe(401);
    const forged = signRelayToken(
      "another-secret-that-is-long-enough-0123456789",
      own,
    );
    expect((await rpc("tools/list", {}, forged)).status).toBe(401);
  });
});
