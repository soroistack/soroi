import { randomUUID } from "node:crypto";
import type { Sender } from "~/features/members/server/test-people";
import { signRelayToken } from "@soroi/mcp";
import { afterAll, beforeAll, expect, it } from "vitest";
import { handleSend } from "~/features/api/server/api";
import { sendDueEmails } from "~/features/emails/server/sender";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { dropSender, makeSender } from "~/features/members/server/test-people";
import { addSuppression } from "~/features/suppressions/server/service";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

let shop: Sender;

beforeAll(async () => {
  shop = await makeSender();
});

afterAll(async () => {
  await dropSender(shop);
  await pool.end();
});

// Account sends tools/list and tools/call as the first request, without initialize.
async function rpc(
  method: string,
  params: Record<string, unknown>,
  access: "read" | "write" = "write",
) {
  const token = signRelayToken(env.AUTH_SECRET, {
    app: "send",
    userId: shop.owner.userId,
    workspaceId: shop.workspaceId,
    access,
    connectionId: randomUUID(),
    clientName: "Claude Code",
  });
  const response = await handleMcpRequest(
    new Request("http://send.soroi.localhost/mcp", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": "2025-06-18",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  );
  return (await response.json()) as {
    result: {
      tools: { name: string }[];
      isError?: boolean;
      content: { text: string }[];
    };
  };
}

it("hides the write tools from read access", async () => {
  const { result } = await rpc("tools/list", {}, "read");
  expect(result.tools.map((tool) => tool.name)).toEqual([
    "list_emails",
    "get_email",
    "list_domains",
    "list_suppressions",
  ]);
});

it("explains why an e-mail did not arrive, without its body", async () => {
  await addSuppression(db, shop.owner, "kati@example.com");
  const sent = await handleSend(
    new Request("http://send.soroi.localhost:3255/api/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${shop.key}` },
      body: JSON.stringify({
        from: `login@${shop.domainName}`,
        to: "kati@example.com",
        subject: "Reset your password",
        text: "https://example.com/reset?token=private",
      }),
    }),
  );
  const { id } = (await sent.json()) as { id: string };
  await sendDueEmails(db);
  const { result } = await rpc("tools/call", {
    name: "get_email",
    arguments: { id },
  });
  const text = result.content[0]!.text;
  expect(text).toContain("is suppressed");
  expect(text).toContain('"reason": "manual"');
  expect(text).not.toContain("token=private");
});

it("adds and checks a domain", async () => {
  const added = await rpc("tools/call", {
    name: "add_domain",
    arguments: { name: "mcp-kask.test" },
  });
  expect(added.result.content[0]!.text).toContain("_soroi-send.mcp-kask.test");
  const checked = await rpc("tools/call", {
    name: "check_domain",
    arguments: { name: "mcp-kask.test" },
  });
  expect(checked.result.content[0]!.text).toContain("is confirmed");
});
