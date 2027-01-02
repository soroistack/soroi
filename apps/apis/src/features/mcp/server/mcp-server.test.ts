import { randomUUID } from "node:crypto";
import type { Actor } from "~/platform/actor";
import { signRelayToken } from "@soroi/mcp";
import { afterAll, beforeAll, expect, it } from "vitest";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { dropOwner, makeOwner } from "~/features/members/server/test-people";
import { pool } from "~/platform/db";
import { env } from "~/platform/env";

let owner: Actor;

beforeAll(async () => {
  owner = await makeOwner();
});

afterAll(async () => {
  await dropOwner(owner);
  await pool.end();
});

// Account sends tools/list and tools/call as the first request, without initialize.
async function rpc(
  method: string,
  params: Record<string, unknown>,
  access: "read" | "write" = "write",
) {
  const token = signRelayToken(env.AUTH_SECRET, {
    app: "apis",
    userId: owner.userId,
    workspaceId: owner.workspaceId,
    access,
    connectionId: randomUUID(),
    clientName: "Claude Code",
  });
  const response = await handleMcpRequest(
    new Request("http://apis.soroi.localhost/mcp", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": "2025-06-18",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  );
  return (await response.json()) as {
    result: {
      tools: { name: string }[];
      isError?: boolean;
      content: { text: string }[];
    };
  };
}

async function call(name: string, input: Record<string, unknown>) {
  const { result } = await rpc("tools/call", { name, arguments: input });
  return result.content[0]!.text;
}

it("hides the write tools from read access", async () => {
  const { result } = await rpc("tools/list", {}, "read");
  expect(result.tools.map((tool) => tool.name)).toEqual([
    "list_projects",
    "get_project",
  ]);
});

it("saves only the parts an agent sends", async () => {
  const made = await call("create_project", {
    api: {
      name: "Kohvik API",
      endpoints: [
        { method: "GET", path: "/menu", about: "The menu" },
        { method: "GET", path: "/old" },
      ],
    },
  });
  const project = /"project": "([^"]+)"/.exec(made)![1]!;
  const saved = await call("save_project", {
    project,
    api: {
      endpoints: [{ method: "POST", path: "/orders" }],
      remove: ["GET /old"],
    },
  });
  expect(saved).toContain("version 2: 2 endpoints");
  const read = await call("get_project", { project, endpoints: ["GET /menu"] });
  expect(read).toContain("The menu");
});
