import { randomUUID } from "node:crypto";
import type { RelayClaims } from "@soroi/mcp";
import { signRelayToken } from "@soroi/mcp";
import { afterAll, describe, expect, it } from "vitest";
import { subscribeChanges } from "~/features/live/server/live-bus";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { pool } from "~/platform/db";
import { env } from "~/platform/env";

// Account sends tools/list and tools/call as the first request, without initialize.
function rpc(method: string, params: Record<string, unknown>, token?: string) {
  return handleMcpRequest(
    new Request("http://issues.soroi.localhost/mcp", {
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

function claims(access: "read" | "write", app: "issues" | "notes" = "issues") {
  return {
    app,
    userId: randomUUID(),
    workspaceId: randomUUID(),
    access,
    connectionId: randomUUID(),
    clientName: "Claude Code",
  } satisfies RelayClaims;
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
    expect(names).toContain("list_issues");
    expect(names).toContain("create_issue");
  });

  it("hides and refuses the write tools for read access", async () => {
    const token = signRelayToken(env.AUTH_SECRET, claims("read"));
    const names = await toolNames(await rpc("tools/list", {}, token));
    expect(names).toContain("get_issue");
    expect(names).not.toContain("update_issue");
    const call = await rpc(
      "tools/call",
      { name: "create_issue", arguments: { team: "WEB", title: "x" } },
      token,
    );
    const body = (await call.json()) as {
      result?: { isError?: boolean };
      error?: unknown;
    };
    expect(body.error ?? body.result?.isError).toBeTruthy();
  });

  it("sets up a new workspace and runs the issue flow by names", async () => {
    const user = randomUUID();
    const workspace = randomUUID();
    await pool.query(
      "insert into auth.users (id, email, name) values ($1, $2, 'Mari')",
      [user, `${user}@soroi.test`],
    );
    await pool.query(
      "insert into auth.workspaces (id, name) values ($1, 'Rocket')",
      [workspace],
    );
    await pool.query(
      "insert into auth.members (workspace_id, user_id, role) values ($1, $2, 'owner')",
      [workspace, user],
    );
    const token = () =>
      signRelayToken(env.AUTH_SECRET, {
        ...claims("write"),
        userId: user,
        workspaceId: workspace,
      });
    const call = async (name: string, args: Record<string, unknown>) => {
      const response = await rpc(
        "tools/call",
        { name, arguments: args },
        token(),
      );
      const body = (await response.json()) as {
        result: { isError?: boolean; content: { text: string }[] };
      };
      return body.result;
    };
    let changes = 0;
    const unsubscribe = subscribeChanges(workspace, () => changes++);

    const created = await call("create_issue", {
      team: "roc",
      title: "Ship the MCP",
      status: "In Progress",
      priority: "high",
      assignee: "me",
      labels: ["feature"],
    });
    expect(created.isError).toBeFalsy();
    expect(created.content[0]?.text).toContain("Created ROC-1");

    const listed = await call("list_issues", {
      assignee: "me",
      status: "in progress",
    });
    expect(listed.content[0]?.text).toContain('"id": "ROC-1"');
    expect(listed.content[0]?.text).toContain('"priority": "high"');
    // Open boards reload after writes only.
    expect(changes).toBe(1);
    unsubscribe();

    expect(
      (await call("update_issue", { issue: "roc-1", status: "Done" })).isError,
    ).toBeFalsy();
    expect((await call("list_issues", {})).content[0]?.text).toBe(
      "No issues match.",
    );
    expect(
      (await call("add_comment", { issue: "ROC-1", body: "Done." })).isError,
    ).toBeFalsy();

    const detail = await call("get_issue", { issue: "ROC-1" });
    expect(detail.content[0]?.text).toContain('"status": "Done"');
    expect(detail.content[0]?.text).toContain('"author": "Mari"');

    const missing = await call("get_issue", { issue: "ROC-99" });
    expect(missing.isError).toBe(true);
    expect(missing.content[0]?.text).toBe("No such issue");

    await pool.query("delete from issues.issue where workspace_id = $1", [
      workspace,
    ]);
    await pool.query("delete from auth.workspaces where id = $1", [workspace]);
    await pool.query("delete from auth.users where id = $1", [user]);
  });

  it("refuses calls without a relay token or with another app's token", async () => {
    expect((await rpc("tools/list", {})).status).toBe(401);
    const notes = signRelayToken(env.AUTH_SECRET, claims("write", "notes"));
    expect((await rpc("tools/list", {}, notes)).status).toBe(401);
  });
});
