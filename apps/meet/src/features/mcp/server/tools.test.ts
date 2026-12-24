import { randomUUID } from "node:crypto";
import type { RelayClaims } from "@soroi/mcp";
import { signRelayToken } from "@soroi/mcp";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

const workspaceId = randomUUID();
const userId = randomUUID();
const stranger = randomUUID();

beforeAll(async () => {
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Mcp test')`,
  );
  for (const id of [userId, stranger]) {
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${id}, ${`${id}@soroi.test`}, 'Tester')`,
    );
  }
  await db.execute(
    sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${userId}, 'member')`,
  );
});

afterAll(async () => {
  await db.execute(
    sql`delete from meet.meeting where workspace_id = ${workspaceId}`,
  );
  await db.execute(sql`delete from auth.workspaces where id = ${workspaceId}`);
  await db.execute(
    sql`delete from auth.users where id in (${userId}, ${stranger})`,
  );
  await pool.end();
});

function call(
  person: string,
  access: RelayClaims["access"],
  method: string,
  params: unknown,
) {
  const token = signRelayToken(env.AUTH_SECRET, {
    app: "meet",
    userId: person,
    workspaceId,
    access,
    connectionId: randomUUID(),
    clientName: "Claude Code",
  } satisfies RelayClaims);
  return handleMcpRequest(
    new Request("http://meet.soroi.localhost/mcp", {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  );
}

const toolNames = async (access: RelayClaims["access"]) => {
  const body = (await (
    await call(userId, access, "tools/list", {})
  ).json()) as { result: { tools: { name: string }[] } };
  return body.result.tools.map((tool) => tool.name);
};

const run = async (name: string, args: unknown) => {
  const body = (await (
    await call(userId, "write", "tools/call", { name, arguments: args })
  ).json()) as { result: { content: { text: string }[]; isError?: boolean } };
  return body.result;
};

describe("meet MCP", () => {
  it("hides the write tools with read access", async () => {
    expect(await toolNames("read")).toEqual(["list_meetings", "read_summary"]);
    expect(await toolNames("write")).toEqual([
      "list_meetings",
      "create_meeting",
      "read_summary",
      "follow_call",
      "write_summary",
      "draw_whiteboard",
    ]);
  });

  it("refuses people outside the workspace", async () => {
    expect((await call(stranger, "write", "tools/list", {})).status).toBe(401);
  });

  it("makes a link at once and a planned one, then lists both", async () => {
    const now = await run("create_meeting", { title: "Quick call" });
    expect(now.isError).toBeFalsy();
    expect(now.content[0]!.text).toMatch(
      /http:\/\/meet\.soroi\.localhost:3235\/[a-z]{3}-[a-z]{4}-[a-z]{3}/,
    );
    const start = new Date(Date.now() + 86_400_000);
    const end = new Date(start.getTime() + 1_800_000);
    const planned = await run("create_meeting", {
      title: "Weekly sync",
      starts_at: start.toISOString(),
      ends_at: end.toISOString(),
    });
    expect(planned.isError).toBeFalsy();
    const list = await run("list_meetings", {});
    expect(list.content[0]!.text).toContain("1 planned, 1 other meeting.");
    expect(list.content[0]!.text).toContain("Weekly sync");
  });

  it("refuses a start without an end, and an end before the start", async () => {
    const start = new Date(Date.now() + 86_400_000);
    expect(
      (await run("create_meeting", { starts_at: start.toISOString() })).isError,
    ).toBe(true);
    const backwards = await run("create_meeting", {
      starts_at: start.toISOString(),
      ends_at: new Date(start.getTime() - 60_000).toISOString(),
    });
    expect(backwards.isError).toBe(true);
    expect(backwards.content[0]!.text).toContain("end after it starts");
  });
});
