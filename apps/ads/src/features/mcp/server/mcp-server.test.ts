import { randomUUID } from "node:crypto";
import type { RelayClaims } from "@soroi/mcp";
import { signRelayToken } from "@soroi/mcp";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adAccount } from "~/features/accounts/server/schema";
import { connectDemoAccount } from "~/features/accounts/server/service";
import { monthBudget } from "~/features/budget/server/schema";
import { campaignTable } from "~/features/campaigns/server/service";
import { listChanges } from "~/features/changes/server/service";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

// Account sends tools/list and tools/call as the first request, without initialize.
function rpc(method: string, params: Record<string, unknown>, token?: string) {
  return handleMcpRequest(
    new Request("http://ads.soroi.localhost/mcp", {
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

function claims(access: "read" | "write", app: "ads" | "notes" = "ads") {
  return {
    app,
    userId,
    workspaceId,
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

async function call(name: string, args: Record<string, unknown>) {
  const token = signRelayToken(env.AUTH_SECRET, claims("write"));
  const response = await rpc("tools/call", { name, arguments: args }, token);
  const body = (await response.json()) as {
    result: { isError?: boolean; content: { text: string }[] };
  };
  return {
    isError: body.result.isError,
    text: body.result.content[0]?.text ?? "",
  };
}

beforeAll(async () => {
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Test')`,
  );
  await db.execute(
    sql`insert into auth.users (id, email, name) values (${userId}, ${`${userId}@soroi.test`}, 'Mari')`,
  );
  await db.execute(
    sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${userId}, 'owner')`,
  );
  await connectDemoAccount(db, {
    workspaceId,
    userId,
    platform: "meta",
    name: "Test",
  });
});

afterAll(async () => {
  await db.delete(adAccount).where(eq(adAccount.workspaceId, workspaceId));
  await db.delete(monthBudget).where(eq(monthBudget.workspaceId, workspaceId));
  await db.execute(sql`delete from auth.users where id = ${userId}`);
  await db.execute(sql`delete from auth.workspaces where id = ${workspaceId}`);
  await pool.end();
});

describe("MCP over the Soroi relay", () => {
  it("lists all tools for write access and hides write tools for read access", async () => {
    const write = signRelayToken(env.AUTH_SECRET, claims("write"));
    expect(await toolNames(await rpc("tools/list", {}, write))).toContain(
      "propose_budget",
    );
    const read = signRelayToken(env.AUTH_SECRET, claims("read"));
    const names = await toolNames(await rpc("tools/list", {}, read));
    expect(names).toContain("list_campaigns");
    expect(names).not.toContain("propose_budget");
    expect(names).not.toContain("propose_status");
  });

  it("refuses calls without a relay token or with another app's token", async () => {
    expect((await rpc("tools/list", {})).status).toBe(401);
    const notes = signRelayToken(env.AUTH_SECRET, claims("write", "notes"));
    expect((await rpc("tools/list", {}, notes)).status).toBe(401);
  });

  it("refuses a person who is no longer in the workspace", async () => {
    const token = signRelayToken(env.AUTH_SECRET, {
      ...claims("write"),
      userId: randomUUID(),
    });
    expect((await rpc("tools/list", {}, token)).status).toBe(401);
  });

  it("reads campaigns and the month", async () => {
    const list = await call("list_campaigns", { days: "7d" });
    expect(list.text).toContain("Winter tyres: Tallinn");
    const month = await call("get_month", {});
    expect(month.isError).toBeFalsy();
    expect(month.text).toContain("EUR");
  });

  it("turns a budget change into a proposal that waits", async () => {
    const result = await call("propose_budget", {
      campaign: "Winter tyres: Tallinn",
      dailyBudget: 2_500,
      reason: "Good cost per result.",
    });
    expect(result.isError).toBeFalsy();
    expect(result.text).toContain("Nothing changes until someone approves it");
    const [waiting] = await listChanges(db, workspaceId, {
      status: ["proposed"],
    });
    expect(waiting).toMatchObject({
      agentName: "Claude Code",
      after: { kind: "budget", dailyBudget: 2_500 },
    });
    const list = await call("list_campaigns", { days: "today" });
    expect(list.text).toMatch(
      /"name": "Winter tyres: Tallinn",[^}]*"dailyBudget": 2000/,
    );
  });

  it("reads a boost that ended, but takes no proposals for it", async () => {
    const list = await call("list_campaigns", { days: "30d" });
    const { campaigns } = JSON.parse(
      list.text.slice(list.text.indexOf("{")),
    ) as { campaigns: { id: string; name: string }[] };
    const { rows } = await campaignTable(db, workspaceId, "30d");
    const ended = rows.find((row) => row.ended);
    expect(campaigns.map((row) => row.id)).toContain(ended?.id);
    const read = await call("get_campaign", { campaign: ended?.id });
    expect(read.isError).toBeFalsy();
    const write = await call("propose_status", {
      campaign: ended?.id,
      status: "paused",
      reason: "x",
    });
    expect(write.isError).toBe(true);
  });

  it("names a missing campaign", async () => {
    const result = await call("propose_status", {
      campaign: "Nope",
      status: "paused",
      reason: "x",
    });
    expect(result.isError).toBe(true);
  });
});
