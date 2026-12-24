import { randomUUID } from "node:crypto";
import type { RelayClaims } from "@soroi/mcp";
import { signRelayToken } from "@soroi/mcp";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { createMonitor } from "~/features/monitors/server/service";
import { env } from "~/platform/env";
import { pool, statusDb } from "~/platform/postgres";

const workspaceId = randomUUID();
const userId = randomUUID();
const stranger = randomUUID();

beforeAll(async () => {
  await statusDb.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Mcp test')`,
  );
  for (const id of [userId, stranger]) {
    await statusDb.execute(
      sql`insert into auth.users (id, email, name) values (${id}, ${`${id}@soroi.test`}, 'Tester')`,
    );
  }
  await statusDb.execute(
    sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${userId}, 'member')`,
  );
  await createMonitor(
    statusDb,
    { userId, workspaceId },
    { name: "Website", url: "https://example.com" },
  );
});

afterAll(async () => {
  await statusDb.execute(
    sql`delete from status.page where workspace_id = ${workspaceId}`,
  );
  await statusDb.execute(
    sql`delete from status.incident where workspace_id = ${workspaceId}`,
  );
  await statusDb.execute(
    sql`delete from status.monitor where workspace_id = ${workspaceId}`,
  );
  await statusDb.execute(
    sql`delete from auth.workspaces where id = ${workspaceId}`,
  );
  await statusDb.execute(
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
    app: "monitor",
    userId: person,
    workspaceId,
    access,
    connectionId: randomUUID(),
    clientName: "Claude Code",
  } satisfies RelayClaims);
  return handleMcpRequest(
    new Request("http://monitor.soroi.localhost/mcp", {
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

describe("uptime MCP tools", () => {
  it("hides write tools with read access", async () => {
    const names = await toolNames("read");
    expect(names).toContain("read_status");
    expect(names).not.toContain("post_incident_update");
    expect(await toolNames("write")).toContain("write_postmortem");
  });

  it("refuses people outside the workspace", async () => {
    expect((await call(stranger, "write", "tools/list", {})).status).toBe(401);
  });

  const run = async (name: string, args: unknown) => {
    const body = (await (
      await call(userId, "write", "tools/call", { name, arguments: args })
    ).json()) as {
      result: { content: { text: string }[]; isError?: boolean };
    };
    return body.result;
  };

  it("creates a status page, then updates the same slug", async () => {
    const slug = `mcp-${workspaceId.slice(0, 8)}`;
    const created = await run("save_status_page", {
      slug,
      title: "Mcp page",
      monitors: [{ monitor: "website", label: "Site" }],
    });
    expect(created.content[0]!.text).toContain("Created");
    const updated = await run("save_status_page", {
      slug,
      title: "Mcp page 2",
      published: false,
      monitors: [],
    });
    expect(updated.content[0]!.text).toContain("Updated");
    expect(updated.content[0]!.text).toContain("0 monitors");
    const missing = await run("save_status_page", {
      slug,
      title: "x",
      monitors: [{ monitor: "nope" }],
    });
    expect(missing.isError).toBe(true);
  });

  it("opens an incident, posts an update and saves a postmortem", async () => {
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
