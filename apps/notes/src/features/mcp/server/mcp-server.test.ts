import { randomUUID } from "node:crypto";
import type { RelayClaims } from "@soroi/mcp";
import { signRelayToken } from "@soroi/mcp";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { page } from "~/features/pages/server/schema";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

// Account sends tools/list and tools/call as the first request, without initialize.
function rpc(method: string, params: Record<string, unknown>, token?: string) {
  return handleMcpRequest(
    new Request("http://notes.soroi.localhost/mcp", {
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

function claims(access: "read" | "write", app: "notes" | "issues" = "notes") {
  return {
    app,
    userId: randomUUID(),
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

afterAll(async () => {
  await db.delete(page).where(eq(page.workspaceId, workspaceId));
  await pool.end();
});

describe("MCP over the Soroi relay", () => {
  it("lists all tools for write access and hides write tools for read access", async () => {
    const write = signRelayToken(env.AUTH_SECRET, claims("write"));
    expect(await toolNames(await rpc("tools/list", {}, write))).toContain(
      "update_page",
    );
    const read = signRelayToken(env.AUTH_SECRET, claims("read"));
    const names = await toolNames(await rpc("tools/list", {}, read));
    expect(names).toContain("get_page");
    expect(names).not.toContain("create_page");
  });

  it("refuses calls without a relay token or with another app's token", async () => {
    expect((await rpc("tools/list", {})).status).toBe(401);
    const issues = signRelayToken(env.AUTH_SECRET, claims("write", "issues"));
    expect((await rpc("tools/list", {}, issues)).status).toBe(401);
  });

  it("writes pages in Markdown with links between them", async () => {
    expect(
      (await call("create_page", { title: "Roadmap" })).isError,
    ).toBeFalsy();
    const missing = await call("create_page", {
      title: "Plan",
      markdown: "See [[Nope]]",
    });
    expect(missing.isError).toBe(true);
    expect(missing.text).toContain("[[Nope]]");

    const plan = await call("create_page", {
      title: "Week",
      markdown: "## Goals\n\n- Ship **MCP**\n- Read [[roadmap]]",
    });
    expect(plan.isError).toBeFalsy();

    const week = await call("get_page", { page: "week" });
    expect(week.text).toContain(
      "## Goals\n\n- Ship **MCP**\n- Read [[Roadmap]]",
    );

    const roadmap = await call("get_page", { page: "Roadmap" });
    expect(roadmap.text).toContain('"linkedFrom": [\n    "Week"\n  ]');

    expect(
      (
        await call("update_page", {
          page: "Week",
          markdown: "Done.",
          append: true,
        })
      ).isError,
    ).toBeFalsy();
    expect((await call("get_page", { page: "Week" })).text).toMatch(
      /\[\[Roadmap\]\]\n\nDone\.\n/,
    );
    expect((await call("search_pages", { query: "ship" })).text).toEqual(
      expect.stringContaining('"title": "Week"'),
    );
  });

  it("sets a page's date and task state, and keeps the parts it is not given", async () => {
    await call("create_page", {
      title: "Dentist",
      when: { date: "2026-12-04", time: "10:00", endTime: "11:00" },
      task: "open",
    });
    const dated = (await call("get_page", { page: "Dentist" })).text;
    for (const part of [
      '"date": "2026-12-04"',
      '"time": "10:00"',
      '"endDate": "2026-12-04"',
      '"endTime": "11:00"',
      '"done": false',
    ]) {
      expect(dated).toContain(part);
    }
    expect(
      (await call("update_page", { page: "Dentist", task: "done" })).isError,
    ).toBeFalsy();
    const done = await call("get_page", { page: "Dentist" });
    expect(done.text).toContain('"done": true');
    expect(done.text).toContain('"time": "10:00"');
    const bad = await call("update_page", {
      page: "Dentist",
      when: { date: "soon" },
    });
    expect(bad.isError).toBe(true);
    expect(
      (await call("update_page", { page: "Dentist", when: null, task: "none" }))
        .isError,
    ).toBeFalsy();
    expect((await call("get_page", { page: "Dentist" })).text).toContain(
      '"plan": null',
    );
  });
});
