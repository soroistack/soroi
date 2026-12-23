import { randomUUID } from "node:crypto";
import type { RelayClaims } from "@soroi/mcp";
import { signRelayToken } from "@soroi/mcp";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ingestEvent } from "~/features/events/server/ingest";
import {
  issueCounts,
  listEnvironments,
  listIssues,
} from "~/features/issues/server/queries";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { projectSummaries } from "~/features/projects/server/summaries";
import { saveReport } from "~/features/reports/server/reports";
import { db } from "~/platform/db";
import { env } from "~/platform/env";
import { pool, statusDb } from "~/platform/postgres";
import { project } from "~/platform/schema";

// Account sends tools/list and tools/call as the first request, without initialize.
function rpc(method: string, params: Record<string, unknown>, token?: string) {
  return handleMcpRequest(
    new Request("http://monitor.soroi.localhost/mcp", {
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

const workspaceId = randomUUID();
const userId = randomUUID();
const projectId = randomUUID();
const lastEventId = randomUUID().replaceAll("-", "");

function claims(
  access: "read" | "write",
  app: "monitor" | "notes" = "monitor",
  workspace = workspaceId,
) {
  return {
    app,
    userId,
    workspaceId: workspace,
    access,
    connectionId: randomUUID(),
    clientName: "Claude Code",
  } satisfies RelayClaims;
}

// The MCP endpoint refuses people who are not members of the token's workspace.
const joined = new Set<string>();
async function join(workspace: string) {
  if (joined.has(workspace)) return;
  joined.add(workspace);
  await statusDb.execute(
    sql`insert into auth.workspaces (id, name) values (${workspace}, 'Errors MCP test')`,
  );
  await statusDb.execute(
    sql`insert into auth.members (workspace_id, user_id, role) values (${workspace}, ${userId}, 'member')`,
  );
}

async function call(
  name: string,
  args: Record<string, unknown>,
  workspace = workspaceId,
) {
  await join(workspace);
  const token = signRelayToken(
    env.AUTH_SECRET,
    claims("write", "monitor", workspace),
  );
  const response = await rpc("tools/call", { name, arguments: args }, token);
  const body = (await response.json()) as {
    result: { isError?: boolean; content: { text: string }[] };
  };
  return {
    isError: body.result.isError,
    text: body.result.content[0]?.text ?? "",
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
  for (const id of joined) {
    await statusDb.execute(sql`delete from auth.workspaces where id = ${id}`);
  }
  await statusDb.execute(sql`delete from auth.users where id = ${userId}`);
  await pool.end();
});

beforeAll(async () => {
  await statusDb.execute(
    sql`insert into auth.users (id, email, name) values (${userId}, ${`${userId}@soroi.test`}, 'Tester')`,
  );
  await join(workspaceId);
  db.insert(project)
    .values({
      id: projectId,
      name: "Shop",
      platform: "node",
      workspaceId,
      publicKey: randomUUID(),
    })
    .run();
  ingestEvent(db, projectId, {
    eventId: lastEventId,
    platform: "node",
    sdk: null,
    level: "error",
    timestamp: new Date(),
    release: null,
    environment: "production",
    message: null,
    exception: {
      type: "TypeError",
      message: "cart is undefined",
      frames: [],
    },
    request: null,
    user: null,
    tags: {},
    breadcrumbs: [],
  });
});

describe("MCP over the Soroi relay", () => {
  it("hides the write tools for read access and refuses other apps' tokens", async () => {
    const read = signRelayToken(env.AUTH_SECRET, claims("read"));
    const names = await toolNames(await rpc("tools/list", {}, read));
    expect(names).toContain("get_issue");
    expect(names).not.toContain("set_issue_status");
    expect((await rpc("tools/list", {})).status).toBe(401);
    const notes = signRelayToken(env.AUTH_SECRET, claims("write", "notes"));
    expect((await rpc("tools/list", {}, notes)).status).toBe(401);
  });

  it("lists, reads and resolves an issue", async () => {
    expect((await call("list_projects", {})).text).toContain('"name": "Shop"');
    const listed = await call("list_issues", { project: "shop" });
    expect(listed.text).toContain("cart is undefined");
    const issueId = Number(/"issue": (\d+)/.exec(listed.text)?.[1]);

    const detail = await call("get_issue", { project: "Shop", issue: issueId });
    expect(detail.text).toContain("TypeError");

    const resolved = await call("set_issue_status", {
      project: "Shop",
      issue: issueId,
      status: "resolved",
    });
    expect(resolved.text).toContain("is resolved");
    expect((await call("list_issues", { project: "Shop" })).text).toBe(
      "No inbox issues in Shop.",
    );
  });

  it("lists bug reports with the last error's issue", async () => {
    saveReport(db, projectId, {
      message: "The cart button does nothing",
      email: "ann@example.com",
      release: "shop@1.2.0",
      environment: "production",
      platform: "rust",
      sdk: "soroi-monitor/0.1.0",
      tags: { os: "linux" },
      breadcrumbs: [],
      lastEventId,
      createdAt: new Date(),
    });
    const listed = await call("list_reports", { project: "Shop" });
    expect(listed.text).toContain("1 bug report in Shop");
    expect(listed.text).toContain("The cart button does nothing");
    expect(listed.text).toContain('"title": "TypeError"');
  });

  it("creates a project once and returns its DSN", async () => {
    const created = await call("create_project", {
      name: "Billing",
      platform: "tanstack-start",
    });
    expect(created.text).toContain("Created project Billing");
    const dsn = /"dsn": "([^"]+)"/.exec(created.text)?.[1];
    expect(dsn).toMatch(/^https?:\/\/[0-9a-f]{32}@[^/]+\/billing(-\d+)?$/);
    const again = await call("create_project", {
      name: "billing",
      platform: "node",
    });
    expect(again.text).toContain("Found project");
    expect(again.text).toContain(dsn);
  });

  it("lists the latest issues of all projects, newest first", async () => {
    const workspace = randomUUID();
    const now = Date.now();
    const ids = new Map<string, string>();
    for (const [name, type, age, environment, request] of [
      ["Web", "OldError", 120_000, "staging", ["POST", "/cart"]],
      [
        "Web",
        "OldError",
        60_000,
        "production",
        ["GET", "https://shop.ee/orders/7?tab=1"],
      ],
      ["Api", "NewError", 0, "production", null],
    ] as const) {
      const id = ids.get(name) ?? randomUUID();
      if (!ids.has(name)) {
        ids.set(name, id);
        db.insert(project)
          .values({
            id,
            name,
            platform: "node",
            workspaceId: workspace,
            publicKey: randomUUID(),
          })
          .run();
      }
      ingestEvent(db, id, {
        eventId: randomUUID().replaceAll("-", ""),
        platform: "node",
        sdk: null,
        level: "error",
        timestamp: new Date(now - age),
        release: null,
        environment,
        message: null,
        exception: { type, message: "boom", frames: [] },
        request: request
          ? { method: request[0], url: request[1], headers: {} }
          : null,
        user: null,
        tags: {},
        breadcrumbs: [],
      });
    }
    const web = listIssues(
      db,
      { workspaceId: workspace },
      { tab: "inbox" },
      new Date(),
    ).find((row) => row.projectName === "Web");
    expect(web?.environments).toEqual(["production", "staging"]);
    expect(web?.request).toBe("GET /orders/7");
    const scope = { workspaceId: workspace };
    expect(listEnvironments(db, scope)).toEqual(["production", "staging"]);
    expect(
      listIssues(
        db,
        scope,
        { tab: "inbox", environment: "staging" },
        new Date(),
      ).map((row) => row.projectName),
    ).toEqual(["Web"]);
    expect(issueCounts(db, scope, "staging").new).toBe(1);
    expect(
      projectSummaries(db, workspace, new Date()).map((row) => row.name),
    ).toEqual(["Web", "Api"]);
    const listed = await call("list_issues", {}, workspace);
    expect(listed.text).toContain("2 issues in all projects");
    expect(listed.text.indexOf("NewError")).toBeLessThan(
      listed.text.indexOf("OldError"),
    );
    expect(listed.text).not.toContain("cart is undefined");
    expect((await call("list_issues", {}, randomUUID())).text).toBe(
      "No inbox issues in all projects.",
    );
  });

  it("does not show another workspace's projects", async () => {
    const other = await call("list_issues", { project: "Shop" }, randomUUID());
    expect(other.isError).toBe(true);
  });
});
