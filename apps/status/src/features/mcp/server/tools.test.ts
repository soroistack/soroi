import { randomUUID } from "node:crypto";
import type { RelayClaims } from "@soroi/mcp";
import { signRelayToken } from "@soroi/mcp";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { createMonitor } from "~/features/monitors/server/service";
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
  await createMonitor(
    db,
    { userId, workspaceId },
    { name: "Website", url: "https://example.com" },
  );
});

afterAll(async () => {
  await db.execute(
    sql`delete from status.incident where workspace_id = ${workspaceId}`,
  );
  await db.execute(
    sql`delete from status.monitor where workspace_id = ${workspaceId}`,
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
    app: "status",
    userId: person,
    workspaceId,
    access,
    connectionId: randomUUID(),
    clientName: "Claude Code",
  } satisfies RelayClaims);
  return handleMcpRequest(
    new Request("http://status.soroi.localhost/mcp", {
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
  ).json()) as {
    result: { tools: { name: string }[] };
  };
  return body.result.tools.map((tool) => tool.name);
};

describe("status MCP", () => {
  it("hides write tools with read access", async () => {
    const names = await toolNames("read");
    expect(names).toContain("read_status");
    expect(names).not.toContain("post_incident_update");
    expect(await toolNames("write")).toContain("write_postmortem");
  });

  it("refuses people outside the workspace", async () => {
    expect((await call(stranger, "write", "tools/list", {})).status).toBe(401);
  });

  it("opens an incident, posts an update and saves a postmortem", async () => {
    const run = async (name: string, args: unknown) => {
      const body = (await (
        await call(userId, "write", "tools/call", { name, arguments: args })
      ).json()) as {
        result: { content: { text: string }[]; isError?: boolean };
      };
      return body.result;
    };
    const opened = await run("create_incident", {
      title: "Slow site",
      impact: "degraded",
      message: "We are looking into it.",
      monitors: ["website"],
    });
    expect(opened.isError).toBeFalsy();
    const id = opened.content[0]!.text.match(/"id": "([^"]+)"/)![1]!;
    expect(
      (
        await run("post_incident_update", {
          incident: id,
          status: "resolved",
          message: "Fixed.",
        })
      ).content[0]!.text,
    ).toContain("now resolved");
    expect(
      (
        await run("write_postmortem", {
          incident: id,
          markdown: "## Cause\nA bug.",
        })
      ).isError,
    ).toBeFalsy();
    const status = await run("read_status", {});
    expect(status.content[0]!.text).not.toContain("Slow site");
    const bad = await run("post_incident_update", {
      incident: id,
      status: "completed",
      message: "x",
    });
    expect(bad.isError).toBe(true);
  });
});
