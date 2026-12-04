import { randomUUID } from "node:crypto";
import type { RelayClaims } from "@soroi/mcp";
import { signRelayToken } from "@soroi/mcp";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { createProject } from "~/features/projects/server/service";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

const workspaceId = randomUUID();
const owner = randomUUID();
const member = randomUUID();

beforeAll(async () => {
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Mcp test')`,
  );
  for (const [userId, role] of [
    [owner, "owner"],
    [member, "member"],
  ] as const) {
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${userId}, ${`${userId}@soroi.test`}, ${role})`,
    );
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${userId}, ${role})`,
    );
  }
  await createProject(
    db,
    { userId: owner, workspaceId, isAdmin: true, timeZone: "Europe/Tallinn" },
    { name: "Website" },
  );
});

afterAll(async () => {
  await db.execute(
    sql`delete from time.entry where workspace_id = ${workspaceId}`,
  );
  await db.execute(
    sql`delete from time.entry_change where workspace_id = ${workspaceId}`,
  );
  await db.execute(
    sql`delete from time.project where workspace_id = ${workspaceId}`,
  );
  await db.execute(sql`delete from auth.workspaces where id = ${workspaceId}`);
  await pool.end();
});

function token(userId: string, access: RelayClaims["access"]) {
  return signRelayToken(env.AUTH_SECRET, {
    app: "time",
    userId,
    workspaceId,
    access,
    connectionId: randomUUID(),
    clientName: "Claude Code",
  } satisfies RelayClaims);
}

async function rpc(
  method: string,
  params: Record<string, unknown>,
  userId: string,
  access: RelayClaims["access"] = "write",
) {
  const response = await handleMcpRequest(
    new Request("http://time.soroi.localhost/mcp", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token(userId, access)}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": "2025-06-18",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  );
  return (await response.json()) as {
    result: {
      tools?: { name: string }[];
      isError?: boolean;
      content?: { text: string }[];
    };
  };
}

const call = async (
  userId: string,
  name: string,
  args: Record<string, unknown> = {},
) => {
  const { result } = await rpc("tools/call", { name, arguments: args }, userId);
  return { isError: result.isError, text: result.content?.[0]?.text ?? "" };
};

describe("mcp tools", () => {
  it("hides write tools from read access", async () => {
    const read = await rpc("tools/list", {}, member, "read");
    const names = read.result.tools!.map((tool) => tool.name);
    expect(names).toContain("get_timer");
    expect(names).not.toContain("start_timer");
  });

  it("starts and stops a timer on a project by name", async () => {
    const started = await call(member, "start_timer", {
      description: "Header",
      project: "website",
    });
    expect(started.isError).toBeFalsy();
    expect((await call(member, "get_timer")).text).toMatch(/A timer runs/);
    expect((await call(member, "stop_timer")).text).toMatch(/Timer stopped/);
    const missing = await call(member, "start_timer", { project: "Nope" });
    expect(missing.isError).toBe(true);
  });

  it("adds an entry and keeps admin tools to admins", async () => {
    const added = await call(member, "add_entry", {
      date: "2026-11-10",
      start: "09:00",
      end: "11:30",
      project: "Website",
    });
    expect(added.text).toMatch(/^Added 2.50 h on 2026-11-10\./);
    const report = await call(member, "hours_report", {
      client: "all",
      from: "2026-11-01",
      to: "2026-11-30",
    });
    expect(report.isError).toBe(true);
    const owned = await call(owner, "hours_report", {
      client: "all",
      from: "2026-11-01",
      to: "2026-11-30",
    });
    expect(owned.text).toMatch(/2\.50 h/);
  });
});
