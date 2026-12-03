import { randomUUID } from "node:crypto";
import type { RelayClaims } from "@soroi/mcp";
import { signRelayToken } from "@soroi/mcp";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { document } from "~/features/documents/server/schema";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

// Account sends tools/list and tools/call as the first request, without initialize.
function rpc(method: string, params: Record<string, unknown>, token?: string) {
  return handleMcpRequest(
    new Request("http://docs.soroi.localhost/mcp", {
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

function claims(access: "read" | "write", app: "docs" | "notes" = "docs") {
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
  await db.delete(document).where(eq(document.workspaceId, workspaceId));
  await pool.end();
});

describe("MCP over the Soroi relay", () => {
  it("lists all tools for write access and hides write tools for read access", async () => {
    const write = signRelayToken(env.AUTH_SECRET, claims("write"));
    expect(await toolNames(await rpc("tools/list", {}, write))).toContain(
      "update_document",
    );
    const read = signRelayToken(env.AUTH_SECRET, claims("read"));
    const names = await toolNames(await rpc("tools/list", {}, read));
    expect(names).toContain("get_document");
    expect(names).not.toContain("create_document");
    expect(names).not.toContain("delete_document");
  });

  it("refuses calls without a relay token or with another app's token", async () => {
    expect((await rpc("tools/list", {})).status).toBe(401);
    const notes = signRelayToken(env.AUTH_SECRET, claims("write", "notes"));
    expect((await rpc("tools/list", {}, notes)).status).toBe(401);
  });

  it("writes documents in Markdown with tables and page breaks", async () => {
    const created = await call("create_document", {
      title: "Offer",
      markdown:
        "## Prices\n\n| Item | Price |\n| --- | --- |\n| Tyres | 80 |\n\n\\pagebreak\n\nTerms.",
      pageSize: "letter",
    });
    expect(created.isError).toBeFalsy();

    const offer = await call("get_document", { document: "offer" });
    expect(offer.text).toContain(
      "## Prices\n\n| Item | Price |\n| --- | --- |\n| Tyres | 80 |\n\n\\pagebreak\n\nTerms.",
    );
    expect(offer.text).toContain('"pageSize": "letter"');

    expect(
      (
        await call("update_document", {
          document: "Offer",
          markdown: "Valid for 30 days.",
          append: true,
          title: "Offer 2027",
        })
      ).isError,
    ).toBeFalsy();
    expect(
      (await call("get_document", { document: "Offer 2027" })).text,
    ).toMatch(/Terms\.\n\nValid for 30 days\.\n/);
    expect((await call("search_documents", { query: "tyres" })).text).toEqual(
      expect.stringContaining('"title": "Offer 2027"'),
    );
  });

  it("deletes a document", async () => {
    await call("create_document", { title: "Draft" });
    expect(
      (await call("delete_document", { document: "Draft" })).isError,
    ).toBeFalsy();
    const gone = await call("get_document", { document: "Draft" });
    expect(gone.isError).toBe(true);
  });
});
