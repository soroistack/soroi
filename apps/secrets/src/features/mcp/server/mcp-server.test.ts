import { randomUUID } from "node:crypto";
import type { RelayClaims } from "@soroi/mcp";
import { signRelayToken } from "@soroi/mcp";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { activity } from "~/features/activity/server/schema";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { createProjectKey } from "~/features/vault/server/project-key";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";
import { project, projectAccess, secret } from "~/platform/schema";

// Account sends tools/list and tools/call as the first request, without initialize.
function rpc(method: string, params: Record<string, unknown>, token?: string) {
  return handleMcpRequest(
    new Request("http://secrets.soroi.localhost/mcp", {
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

const ann = randomUUID();
const ben = randomUUID();
let workspaceId = "";
const projectId = randomUUID();

function claims(
  userId: string,
  access: "read" | "write",
  app: "secrets" | "notes" = "secrets",
) {
  return {
    app,
    userId,
    workspaceId,
    access,
    connectionId: randomUUID(),
    clientName: "Claude Code",
  } satisfies RelayClaims;
}

async function call(
  userId: string,
  name: string,
  args: Record<string, unknown>,
  access: "read" | "write" = "write",
) {
  const token = signRelayToken(env.AUTH_SECRET, claims(userId, access));
  const response = await rpc("tools/call", { name, arguments: args }, token);
  const body = (await response.json()) as {
    result?: { isError?: boolean; content: { text: string }[] };
    error?: { message: string };
  };
  return {
    isError: Boolean(body.error ?? body.result?.isError),
    text: body.result?.content[0]?.text ?? body.error?.message ?? "",
  };
}

async function toolNames(response: Response) {
  expect(response.status).toBe(200);
  const body = (await response.json()) as {
    result: { tools: { name: string }[] };
  };
  return body.result.tools.map((tool) => tool.name);
}

beforeAll(async () => {
  const [workspace] = await db
    .execute<{ id: string }>(
      sql`insert into auth.workspaces (name) values ('MCP test') returning id`,
    )
    .then((result) => result.rows);
  workspaceId = workspace!.id;
  await db.insert(project).values({
    id: projectId,
    workspaceId,
    name: "Shop",
    wrappedKey: createProjectKey(projectId).wrapped,
    createdBy: ann,
  });
  await db
    .insert(projectAccess)
    .values({ projectId, userId: ann, canEdit: true, grantedBy: ann });
});

afterAll(async () => {
  await db.execute(sql`delete from auth.workspaces where name = 'MCP test'`);
  await db.delete(activity).where(eq(activity.workspaceId, workspaceId));
  await pool.end();
});

describe("MCP over the Soroi relay", () => {
  it("hides the write tools for read access and refuses other apps' tokens", async () => {
    const read = signRelayToken(env.AUTH_SECRET, claims(ann, "read"));
    const names = await toolNames(await rpc("tools/list", {}, read));
    expect(names).toContain("reveal_secret");
    expect(names).not.toContain("save_secret");
    expect((await rpc("tools/list", {})).status).toBe(401);
    const notes = signRelayToken(
      env.AUTH_SECRET,
      claims(ann, "write", "notes"),
    );
    expect((await rpc("tools/list", {}, notes)).status).toBe(401);
  });

  it("adds, changes and reveals secrets, and logs the reveal", async () => {
    const added = await call(ann, "save_secret", {
      project: "shop",
      kind: "api_key",
      name: "Stripe",
      url: "https://stripe.com",
      fields: { value: "sk_test_1", notes: "Test mode" },
    });
    expect(added.text).toContain("Added Stripe");

    const changed = await call(ann, "save_secret", {
      project: "Shop",
      kind: "api_key",
      name: "stripe",
      fields: { value: "sk_test_2" },
    });
    expect(changed.text).toContain("Changed Stripe");

    const [stored] = await db
      .select()
      .from(secret)
      .where(eq(secret.projectId, projectId));
    expect(stored?.sealed).not.toContain("sk_test_2");
    expect(stored?.valueChangedAt).not.toBeNull();

    const listed = await call(ann, "list_secrets", { project: "Shop" });
    expect(listed.text).toContain('"name": "Stripe"');
    expect(listed.text).not.toContain("sk_test");

    const revealed = await call(
      ann,
      "reveal_secret",
      { project: "Shop", secret: "Stripe" },
      "read",
    );
    expect(revealed.text).toContain('"value": "sk_test_2"');
    expect(revealed.text).toContain('"notes": "Test mode"');

    const log = await db
      .select({ action: activity.action })
      .from(activity)
      .where(and(eq(activity.projectId, projectId), eq(activity.actorId, ann)));
    expect(log.map((row) => row.action).sort()).toEqual([
      "secret.agent_reveal",
      "secret.create",
      "secret.update",
    ]);
  });

  it("opens nothing for a member without a grant", async () => {
    expect((await call(ben, "list_projects", {})).text).toBe(
      "No projects you can open.",
    );
    const revealed = await call(ben, "reveal_secret", {
      project: "Shop",
      secret: "Stripe",
    });
    expect(revealed.isError).toBe(true);
    expect(revealed.text).not.toContain("sk_test");
  });
});
