import { randomUUID } from "node:crypto";
import type { Actor } from "~/platform/actor";
import { signRelayToken } from "@soroi/mcp";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { newsletter } from "~/features/newsletters/server/schema";
import {
  changeDraft,
  getNewsletter,
} from "~/features/newsletters/server/service";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

const actor: Actor = {
  userId: randomUUID(),
  workspaceId: randomUUID(),
  isAdmin: false,
};

const mail = (body: string) =>
  `<!doctype html><html><body><h1>New beans</h1><p>${body}</p><p>{{postal_address}} <a href="{{unsubscribe_url}}">Unsubscribe</a></p></body></html>`;

beforeAll(async () => {
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${actor.workspaceId}, 'Test')`,
  );
  await db.execute(
    sql`insert into auth.users (id, email, name) values (${actor.userId}, ${`${actor.userId}@soroi.test`}, 'Mari')`,
  );
  await db.execute(
    sql`insert into auth.members (workspace_id, user_id, role) values (${actor.workspaceId}, ${actor.userId}, 'member')`,
  );
});

afterAll(async () => {
  await db
    .delete(newsletter)
    .where(eq(newsletter.workspaceId, actor.workspaceId));
  await db.execute(sql`delete from auth.users where id = ${actor.userId}`);
  await db.execute(
    sql`delete from auth.workspaces where id = ${actor.workspaceId}`,
  );
  await pool.end();
});

async function rpc(
  method: string,
  params: Record<string, unknown>,
  access: "read" | "write" = "write",
) {
  const token = signRelayToken(env.AUTH_SECRET, {
    app: "newsletters",
    userId: actor.userId,
    workspaceId: actor.workspaceId,
    access,
    connectionId: randomUUID(),
    clientName: "Claude Code",
  });
  const response = await handleMcpRequest(
    new Request("http://newsletters.soroi.localhost/mcp", {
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

async function call(name: string, args: Record<string, unknown>) {
  const { result } = await rpc("tools/call", { name, arguments: args });
  return { isError: result.isError, text: result.content[0]!.text };
}

it("hides the write tools from read access", async () => {
  const { result } = await rpc("tools/list", {}, "read");
  expect(result.tools.map((tool) => tool.name)).toEqual([
    "get_guide",
    "list_newsletters",
    "get_newsletter",
  ]);
});

it("lets the agent design and the person change words, without losing either", async () => {
  const input = { subject: "New beans", previewText: "Peach" };
  const broken = await call("create_newsletter", {
    ...input,
    html: "<p>Hi</p>",
  });
  expect(broken.isError).toBe(true);
  expect(broken.text).toContain("unsubscribe link");

  const made = await call("create_newsletter", {
    ...input,
    html: mail("Guji"),
  });
  const [, id] = /"id": "([^"]+)"/.exec(made.text)!;
  await changeDraft(db, actor, id!, 1, { texts: { 1: "Guji is back" } });

  const late = { id, revision: 1, html: mail("Guji, redesigned") };
  expect((await call("update_newsletter", late)).text).toContain(
    "Read it again",
  );
  const read = await call("get_newsletter", { id });
  expect(read.text).toContain("<p>Guji is back</p>");

  await call("update_newsletter", { ...late, revision: 2 });
  const { html, revision } = await getNewsletter(db, actor, id!);
  expect(html).toContain("Guji, redesigned");
  expect(revision).toBe(3);
});
