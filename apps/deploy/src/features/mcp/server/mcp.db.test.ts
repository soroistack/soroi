import { randomUUID } from "node:crypto";
import type { McpScope } from "~/features/operations/operations";
import type { Guards } from "~/features/operations/server/guards";
import type { OperationsDeps } from "~/features/operations/server/service";
import type { Db } from "~/platform/db";
import { and, eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { z } from "zod/v4";
import {
  oauthAccessToken,
  oauthApplication,
  user,
  verification,
} from "~/features/accounts/server/auth-schema";
import { coreTools } from "~/features/mcp/server/core-tools";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { McpGrant } from "~/features/mcp/server/schema";
import {
  grantConsent,
  listGrantsForUser,
  revokeGrant,
} from "~/features/mcp/server/service";
import { buildTools } from "~/features/mcp/server/tool-registry";
import {
  defineOperation,
  FREE,
} from "~/features/operations/server/define-operation";
import { createRegistry } from "~/features/operations/server/registry";
import { approvePlan } from "~/features/operations/server/service";
import { workspaceRename } from "~/features/operations/server/workspace-rename";
import {
  Workspace,
  WorkspaceMember,
} from "~/features/workspaces/server/schema";
import { createPersonalWorkspace } from "~/features/workspaces/server/service";
import { hashToken } from "~/platform/encryption";
import { schema } from "~/platform/schema";

const databaseUrl = process.env.TEST_DATABASE_URL;
const BASE_URL = "https://dokkr.test";

const subject = { type: "workspace", id: null, label: "test" } as const;

const buyServer = defineOperation({
  name: "test.buy_server",
  description: "Test operation.",
  input: z.object({ cents: z.number().int() }),
  plan: (_ctx, input) =>
    Promise.resolve({
      summary: "Create server web-1",
      effects: ["Create server web-1 (CX23, fsn1)"],
      destructive: false,
      paid: true,
      cost: {
        lines: [{ label: "Server CX23", monthlyCents: input.cents }],
        monthlyCents: input.cents,
      },
      subject,
    }),
  execute: () => Promise.resolve({ serverId: 42 }),
});

const deleteServer = defineOperation({
  name: "test.delete_server",
  description: "Test operation.",
  input: z.object({ server: z.string() }),
  plan: (_ctx, input) =>
    Promise.resolve({
      summary: `Delete server ${input.server}`,
      effects: [`Delete server ${input.server}`],
      destructive: true,
      paid: false,
      cost: FREE,
      subject,
    }),
  execute: () => Promise.resolve({ deleted: true }),
});

const allowAll: Guards = {
  checkQuota: () => Promise.resolve({ ok: true }),
  checkSpendCap: () => Promise.resolve({ ok: true }),
};

const operations: OperationsDeps = {
  registry: createRegistry([workspaceRename, buyServer, deleteServer]),
  guards: allowAll,
};
const tools = buildTools(operations.registry, coreTools);

interface RpcResponse {
  result?: {
    tools?: { name: string }[];
    content?: { type: string; text: string }[];
    isError?: boolean;
  };
  error?: { code: number; message: string };
}

describe.skipIf(!databaseUrl)("MCP server (database)", () => {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 4 });
  const db: Db = drizzle({ client: pool, schema, casing: "snake_case" });
  const userIds: string[] = [];
  const workspaceIds: string[] = [];

  afterAll(async () => {
    if (workspaceIds.length > 0) {
      await db.delete(Workspace).where(inArray(Workspace.id, workspaceIds));
    }
    if (userIds.length > 0) {
      await db.delete(user).where(inArray(user.id, userIds));
    }
    await pool.end();
  });

  async function createMember() {
    const id = randomUUID();
    userIds.push(id);
    await db
      .insert(user)
      .values({ id, name: "Agent Owner", email: `${id}@example.test` });
    const workspace = await createPersonalWorkspace(db, {
      id,
      name: "Agent Owner",
    });
    workspaceIds.push(workspace.id);
    return { userId: id, workspace };
  }

  // A dynamically registered client, like Claude Code creates on first connect.
  async function registerClient(userId: string, name = "Claude Code") {
    const clientId = randomUUID();
    const now = new Date();
    await db.insert(oauthApplication).values({
      id: randomUUID(),
      name,
      clientId,
      redirectUrls: "http://localhost:33418/callback",
      type: "public",
      userId,
      createdAt: now,
      updatedAt: now,
    });
    return clientId;
  }

  async function startConsent(userId: string, clientId: string) {
    const consentCode = randomUUID();
    const now = new Date();
    await db.insert(verification).values({
      id: randomUUID(),
      identifier: consentCode,
      value: JSON.stringify({ clientId, userId, requireConsent: true }),
      expiresAt: new Date(now.getTime() + 600_000),
      createdAt: now,
      updatedAt: now,
    });
    return consentCode;
  }

  async function issueToken(
    userId: string,
    clientId: string,
    ttlMs = 3_600_000,
  ) {
    const accessToken = `test-${randomUUID()}`;
    const now = new Date();
    await db.insert(oauthAccessToken).values({
      id: randomUUID(),
      accessToken: hashToken(accessToken),
      refreshToken: hashToken(`refresh-${randomUUID()}`),
      accessTokenExpiresAt: new Date(now.getTime() + ttlMs),
      refreshTokenExpiresAt: new Date(now.getTime() + 86_400_000),
      clientId,
      userId,
      scopes: "openid offline_access",
      createdAt: now,
      updatedAt: now,
    });
    return accessToken;
  }

  async function connect(args: {
    scope: McpScope;
    spendCapCents?: number;
    member?: Awaited<ReturnType<typeof createMember>>;
    clientName?: string;
  }) {
    const member = args.member ?? (await createMember());
    const clientId = await registerClient(member.userId, args.clientName);
    const consentCode = await startConsent(member.userId, clientId);
    const granted = await grantConsent(
      db,
      {
        consentCode,
        userId: member.userId,
        workspaceId: member.workspace.id,
        scope: args.scope,
        spendCapCents: args.spendCapCents ?? 0,
      },
      () => Promise.resolve("code-issued"),
    );
    if (!granted.ok) throw new Error(granted.message);
    const token = await issueToken(member.userId, clientId);
    return { ...member, clientId, grantId: granted.grantId, token };
  }

  function post(token: string | null, body: unknown) {
    const headers = new Headers({
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    });
    if (token) headers.set("authorization", `Bearer ${token}`);
    return handleMcpRequest(
      new Request(`${BASE_URL}/mcp`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      }),
      { db, baseUrl: BASE_URL, operations, tools },
    );
  }

  async function rpc(token: string, method: string, params: unknown = {}) {
    const response = await post(token, {
      jsonrpc: "2.0",
      id: 1,
      method,
      params,
    });
    expect(response.status).toBe(200);
    return (await response.json()) as RpcResponse;
  }

  async function callTool(token: string, name: string, args: unknown = {}) {
    const response = await rpc(token, "tools/call", { name, arguments: args });
    const text = response.result?.content?.[0]?.text ?? "";
    return { response, text, isError: response.result?.isError === true };
  }

  it("answers initialize and lists tools by scope", async () => {
    const reader = await connect({ scope: "read" });
    const init = await rpc(reader.token, "initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "test", version: "1.0.0" },
    });
    expect(init.error).toBeUndefined();

    const readTools = await rpc(reader.token, "tools/list");
    const readNames = readTools.result?.tools?.map((tool) => tool.name);
    expect(readNames).toContain("get_workspace");
    expect(readNames).not.toContain("workspace_rename");
    expect(readNames).not.toContain("execute_approved_plan");

    const writer = await connect({ scope: "write" });
    const writeTools = await rpc(writer.token, "tools/list");
    const writeNames = writeTools.result?.tools?.map((tool) => tool.name);
    expect(writeNames).toContain("workspace_rename");
    expect(writeNames).toContain("test_buy_server");
    expect(writeNames).toContain("execute_approved_plan");
  });

  it("refuses write tools for a read-only grant", async () => {
    const reader = await connect({ scope: "read" });
    const { response, isError } = await callTool(
      reader.token,
      "workspace_rename",
      { name: "Hacked" },
    );
    expect(response.error ?? isError).toBeTruthy();
    const [row] = await db
      .select({ name: Workspace.name })
      .from(Workspace)
      .where(eq(Workspace.id, reader.workspace.id));
    expect(row?.name).toBe(reader.workspace.name);
  });

  it("runs free changes at once and records the MCP actor", async () => {
    const writer = await connect({ scope: "write" });
    const renamed = await callTool(writer.token, "workspace_rename", {
      name: "Agent HQ",
    });
    expect(renamed.isError).toBe(false);
    expect(renamed.text).toContain('"status": "executed"');
    const [row] = await db
      .select({ name: Workspace.name })
      .from(Workspace)
      .where(eq(Workspace.id, writer.workspace.id));
    expect(row?.name).toBe("Agent HQ");

    const status = await callTool(writer.token, "list_audit_events", {
      limit: 5,
    });
    expect(status.text).toContain('"type": "mcp"');
  });

  it("auto-approves paid changes within the cap and asks for approval above it", async () => {
    const writer = await connect({ scope: "write", spendCapCents: 1000 });
    const cheap = await callTool(writer.token, "test_buy_server", {
      cents: 600,
    });
    expect(cheap.text).toContain('"status": "executed"');

    const over = await callTool(writer.token, "test_buy_server", {
      cents: 600,
    });
    expect(over.isError).toBe(false);
    expect(over.text).toContain('"status": "awaiting_approval"');
    expect(over.text).toMatch(
      new RegExp(`${BASE_URL}/approvals/[0-9a-f-]{36}`),
    );

    const destructive = await callTool(writer.token, "test_delete_server", {
      server: "web-1",
    });
    expect(destructive.text).toContain('"status": "awaiting_approval"');
  });

  it("runs an approved plan only for the grant that created it", async () => {
    const member = await createMember();
    const first = await connect({ scope: "write", member });
    const second = await connect({
      scope: "write",
      member,
      clientName: "Cursor",
    });

    const asked = await callTool(first.token, "test_buy_server", {
      cents: 900,
    });
    const planId = /approvals\/([0-9a-f-]{36})/.exec(asked.text)?.[1];
    if (!planId) throw new Error("Expected an approval link.");

    const early = await callTool(first.token, "execute_approved_plan", {
      planId,
    });
    expect(early.isError).toBe(true);
    expect(early.text).toContain("waiting for approval");

    const approved = await approvePlan(db, {
      planId,
      workspace: member.workspace,
      user: { id: member.userId },
    });
    expect(approved.ok).toBe(true);

    const other = await callTool(second.token, "execute_approved_plan", {
      planId,
    });
    expect(other.isError).toBe(true);
    expect(other.text).toContain("only run plans it created");

    const own = await callTool(first.token, "execute_approved_plan", {
      planId,
    });
    expect(own.isError).toBe(false);
    expect(own.text).toContain('"serverId": 42');

    const status = await callTool(second.token, "get_plan_status", {
      planId,
    });
    expect(status.text).toContain('"status": "executed"');
  });

  it("answers 401 with resource metadata for missing, unknown, expired and revoked tokens", async () => {
    const challenge = `Bearer resource_metadata="${BASE_URL}/.well-known/oauth-protected-resource"`;
    const body = { jsonrpc: "2.0", id: 1, method: "tools/list" };

    const missing = await post(null, body);
    expect(missing.status).toBe(401);
    expect(missing.headers.get("www-authenticate")).toBe(challenge);

    const unknown = await post("nope", body);
    expect(unknown.status).toBe(401);
    expect(unknown.headers.get("www-authenticate")).toContain(
      'error="invalid_token"',
    );

    const writer = await connect({ scope: "write" });
    const expired = await issueToken(writer.userId, writer.clientId, -1000);
    expect((await post(expired, body)).status).toBe(401);

    expect((await post(writer.token, body)).status).toBe(200);
    expect(
      await revokeGrant(db, { grantId: writer.grantId, userId: writer.userId }),
    ).toEqual({ ok: true });
    expect((await post(writer.token, body)).status).toBe(401);
    const tokens = await db
      .select()
      .from(oauthAccessToken)
      .where(eq(oauthAccessToken.clientId, writer.clientId));
    expect(tokens).toEqual([]);
  });

  it("answers 401 when the user left the workspace", async () => {
    const writer = await connect({ scope: "write" });
    await db
      .delete(WorkspaceMember)
      .where(
        and(
          eq(WorkspaceMember.workspaceId, writer.workspace.id),
          eq(WorkspaceMember.userId, writer.userId),
        ),
      );
    const response = await post(writer.token, {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/list",
    });
    expect(response.status).toBe(401);
  });

  it("stores one active grant per client and refuses another user's consent code", async () => {
    const member = await createMember();
    const stranger = await createMember();
    const clientId = await registerClient(member.userId);
    const args = {
      userId: member.userId,
      workspaceId: member.workspace.id,
      scope: "read" as const,
      spendCapCents: 0,
    };

    const stolen = await grantConsent(
      db,
      {
        ...args,
        userId: stranger.userId,
        workspaceId: stranger.workspace.id,
        consentCode: await startConsent(member.userId, clientId),
      },
      () => Promise.resolve("issued"),
    );
    expect(stolen).toMatchObject({ ok: false, reason: "not_found" });

    const otherWorkspace = await grantConsent(
      db,
      {
        ...args,
        workspaceId: stranger.workspace.id,
        consentCode: await startConsent(member.userId, clientId),
      },
      () => Promise.resolve("issued"),
    );
    expect(otherWorkspace).toMatchObject({ ok: false, reason: "not_found" });

    const first = await grantConsent(
      db,
      { ...args, consentCode: await startConsent(member.userId, clientId) },
      () => Promise.resolve("issued"),
    );
    const second = await grantConsent(
      db,
      {
        ...args,
        scope: "write",
        spendCapCents: 500,
        consentCode: await startConsent(member.userId, clientId),
      },
      () => Promise.resolve("issued"),
    );
    if (!first.ok || !second.ok) throw new Error("Expected grants.");

    const grants = await listGrantsForUser(db, member.userId);
    expect(grants).toMatchObject([
      {
        id: second.grantId,
        clientName: "Claude Code",
        scope: "write",
        spendCapCents: 500,
      },
    ]);
    const [old] = await db
      .select({ revokedAt: McpGrant.revokedAt })
      .from(McpGrant)
      .where(eq(McpGrant.id, first.grantId));
    expect(old?.revokedAt).toBeInstanceOf(Date);

    const failed = grantConsent(
      db,
      { ...args, consentCode: await startConsent(member.userId, clientId) },
      () => Promise.reject(new Error("plugin failed")),
    );
    await expect(failed).rejects.toThrow("plugin failed");
    expect(
      (await listGrantsForUser(db, member.userId)).map((grant) => grant.id),
    ).toEqual([second.grantId]);
  });
});
