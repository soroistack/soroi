import type { RelayClaims } from "@soroi/mcp";
import { signRelayToken } from "@soroi/mcp";
import { beforeEach, describe, expect, it } from "vitest";
import { createApiToken } from "~/features/api-tokens/server/service";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { db } from "~/platform/db";
import { env } from "~/platform/env";
import { resetDatabase, seedProject } from "~/platform/test-database";

// Account sends tools/list and tools/call as the first request, without initialize.
function rpc(method: string, params: Record<string, unknown>, token?: string) {
  return handleMcpRequest(
    new Request("http://translate.soroi.localhost/mcp", {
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

function claimsFor(
  seeded: { userId: string; workspaceId: string },
  access: "read" | "write",
): RelayClaims {
  return {
    app: "translate",
    userId: seeded.userId,
    workspaceId: seeded.workspaceId,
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

type CallBody = {
  error?: unknown;
  result?: { isError?: boolean; content: { text: string }[] };
};

async function call(
  token: string,
  name: string,
  args: Record<string, unknown>,
): Promise<CallBody> {
  const response = await rpc("tools/call", { name, arguments: args }, token);
  expect(response.status).toBe(200);
  return (await response.json()) as CallBody;
}

describe("MCP over the Soroi relay", () => {
  beforeEach(resetDatabase);

  it("lists all tools for write access without initialize", async () => {
    const token = signRelayToken(
      env.AUTH_SECRET,
      claimsFor(await seedProject(), "write"),
    );
    const names = await toolNames(await rpc("tools/list", {}, token));
    expect(names).toContain("list_projects");
    expect(names).toContain("upsert_translations");
  });

  it("answers a tool call as the first request", async () => {
    const token = signRelayToken(
      env.AUTH_SECRET,
      claimsFor(await seedProject(), "read"),
    );
    const body = await call(token, "list_projects", {});
    expect(body.result?.content[0]?.text).toContain('"slug": "shop"');
  });

  it("writes a change set with the agent's name", async () => {
    const seeded = await seedProject();
    const token = signRelayToken(env.AUTH_SECRET, claimsFor(seeded, "write"));
    const written = await call(token, "upsert_translations", {
      project: "shop",
      message: "Added the cart title, task ABC-42",
      keys: [{ key: "cart.title", values: { et: "Ostukorv", en: "Cart" } }],
    });
    expect(written.result?.isError).toBeFalsy();
    const changes = await call(token, "list_changes", {
      project: seeded.projectId,
    });
    expect(changes.result?.content[0]?.text).toContain(
      '"client": "Claude Code"',
    );
  });

  it("hides and refuses the write tools for read access", async () => {
    const token = signRelayToken(
      env.AUTH_SECRET,
      claimsFor(await seedProject(), "read"),
    );
    const names = await toolNames(await rpc("tools/list", {}, token));
    expect(names).toContain("list_keys");
    expect(names).not.toContain("upsert_translations");
    expect(names).not.toContain("delete_keys");
    expect(names).not.toContain("add_key_place");

    const response = await rpc(
      "tools/call",
      {
        name: "upsert_translations",
        arguments: {
          project: "shop",
          message: "Sneaky change",
          keys: [{ key: "a", values: { et: "a" } }],
        },
      },
      token,
    );
    const body = (await response.json()) as CallBody;
    expect(body.error ?? body.result?.isError).toBeTruthy();
  });

  it("does not find a project of another workspace", async () => {
    await seedProject("theirs");
    const token = signRelayToken(
      env.AUTH_SECRET,
      claimsFor(await seedProject("mine"), "write"),
    );
    const listed = await call(token, "list_projects", {});
    expect(listed.result?.content[0]?.text).not.toContain("theirs");
    const info = await call(token, "project_info", { project: "theirs" });
    expect(info.result?.isError).toBe(true);
    expect(info.result?.content[0]?.text).toContain("not found");
  });

  it("refuses a call without a relay token, with another app's token or with a project token", async () => {
    const seeded = await seedProject();
    expect((await rpc("tools/list", {})).status).toBe(401);
    const other = signRelayToken(env.AUTH_SECRET, {
      ...claimsFor(seeded, "write"),
      app: "design",
    });
    expect((await rpc("tools/list", {}, other)).status).toBe(401);
    const forged = signRelayToken(
      "another-secret-that-is-long-enough-0123456789",
      claimsFor(seeded, "write"),
    );
    expect((await rpc("tools/list", {}, forged)).status).toBe(401);
    const { token: projectToken } = await createApiToken(db, {
      projectId: seeded.projectId,
      name: "CI",
      canWrite: true,
      userId: seeded.userId,
    });
    expect((await rpc("tools/list", {}, projectToken)).status).toBe(401);
  });
});
