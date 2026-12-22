import { randomUUID } from "node:crypto";
import type { RelayClaims } from "@soroi/mcp";
import type { Guards } from "~/features/operations/server/guards";
import type { OperationsDeps } from "~/features/operations/server/service";
import type { Db } from "~/platform/db";
import { signRelayToken } from "@soroi/mcp";
import { and, eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { afterAll, describe, expect, it, vi } from "vitest";
import { z } from "zod/v4";
import * as identityPeople from "~/features/accounts/server/identity-test-people";
import { AuditEvent } from "~/features/audit/server/schema";
import { coreTools } from "~/features/mcp/server/core-tools";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { buildTools } from "~/features/mcp/server/tool-registry";
import {
  defineOperation,
  FREE,
} from "~/features/operations/server/define-operation";
import { createRegistry } from "~/features/operations/server/registry";
import { approvePlan } from "~/features/operations/server/service";
import { testRenameWorkspace } from "~/features/operations/server/test-operations";
import { Workspace } from "~/features/workspaces/server/schema";
import { schema } from "~/platform/schema";

const databaseUrl = process.env.TEST_DATABASE_URL;

const BASE_URL = "https://dokkr.test";
const SECRET = "test-relay-secret-test-relay-secret-0123";
// Lazy env imports in the operations engine read these.
vi.stubEnv("POSTGRES_URL", databaseUrl ?? "postgres://localhost/unused");
vi.stubEnv("BASE_URL", BASE_URL);
vi.stubEnv("AUTH_SECRET", SECRET);
vi.stubEnv("ENCRYPTION_KEYS", `v1:${Buffer.alloc(32, 7).toString("base64")}`);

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
  registry: createRegistry([testRenameWorkspace, buyServer, deleteServer]),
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

const toolsList = { jsonrpc: "2.0", id: 1, method: "tools/list" };

describe.skipIf(!databaseUrl)("MCP server (database)", () => {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 4 });
  const db: Db = drizzle({ client: pool, schema, casing: "snake_case" });
  const userIds: string[] = [];
  const workspaceIds: string[] = [];
  const soroiWorkspaceIds: string[] = [];

  afterAll(async () => {
    if (workspaceIds.length > 0) {
      await db.delete(Workspace).where(inArray(Workspace.id, workspaceIds));
    }
    await identityPeople.deleteTestIdentity({
      userIds,
      workspaceIds: soroiWorkspaceIds,
    });
    await identityPeople.closeTestIdentity();
    await pool.end();
  });

  async function createMember() {
    const id = randomUUID();
    userIds.push(id);
    await identityPeople.createTestPerson({
      id,
      name: "Agent Owner",
      email: `${id}@example.test`,
    });
    const workspace = await identityPeople.createTestWorkspace(db, {
      id,
      name: "Agent Owner",
    });
    workspaceIds.push(workspace.id);
    soroiWorkspaceIds.push(workspace.id);
    return { userId: id, workspace };
  }

  // What Soroi Account sends for one agent of the person: a relay token for Deploy.
  function relayToken(
    member: { userId: string; workspace: { id: string } },
    overrides: Partial<RelayClaims> = {},
    options: { secret?: string; now?: Date } = {},
  ) {
    return signRelayToken(
      options.secret ?? SECRET,
      {
        app: "deploy",
        userId: member.userId,
        workspaceId: member.workspace.id,
        access: "write",
        connectionId: randomUUID(),
        clientName: "Claude Code",
        ...overrides,
      },
      options.now,
    );
  }

  async function connect(access: RelayClaims["access"]) {
    const member = await createMember();
    return { ...member, token: relayToken(member, { access }) };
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
      { db, baseUrl: BASE_URL, secret: SECRET, operations, tools },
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

  it("answers tools/list as the first request and lists tools by access", async () => {
    const reader = await connect("read");
    const readTools = await rpc(reader.token, "tools/list");
    expect(readTools.error).toBeUndefined();
    const readNames = readTools.result?.tools?.map((tool) => tool.name);
    expect(readNames).toContain("get_workspace");
    expect(readNames).not.toContain("test_rename_workspace");
    expect(readNames).not.toContain("execute_approved_plan");

    const writer = await connect("write");
    const writeTools = await rpc(writer.token, "tools/list");
    const writeNames = writeTools.result?.tools?.map((tool) => tool.name);
    expect(writeNames).toContain("test_rename_workspace");
    expect(writeNames).toContain("test_buy_server");
    expect(writeNames).toContain("execute_approved_plan");
  });

  it("refuses write tools for read access", async () => {
    const reader = await connect("read");
    const { response, isError } = await callTool(
      reader.token,
      "test_rename_workspace",
      { name: "Hacked" },
    );
    expect(response.error ?? isError).toBeTruthy();
    const [row] = await db
      .select({ name: Workspace.name })
      .from(Workspace)
      .where(eq(Workspace.id, reader.workspace.id));
    expect(row?.name).toBe(reader.workspace.name);
  });

  it("runs free changes at once and records the agent's name", async () => {
    const writer = await connect("write");
    const renamed = await callTool(writer.token, "test_rename_workspace", {
      name: "Agent HQ",
    });
    expect(renamed.isError).toBe(false);
    expect(renamed.text).toContain('"status": "executed"');
    const [row] = await db
      .select({ name: Workspace.name })
      .from(Workspace)
      .where(eq(Workspace.id, writer.workspace.id));
    expect(row?.name).toBe("Agent HQ");

    const events = await db
      .select({ label: AuditEvent.actorLabel })
      .from(AuditEvent)
      .where(
        and(
          eq(AuditEvent.workspaceId, writer.workspace.id),
          eq(AuditEvent.actorType, "mcp"),
        ),
      );
    expect(events.length).toBeGreaterThan(0);
    expect(events[0]?.label).toMatch(/^MCP token \S+ \(Claude Code\)$/);
  });

  it("asks for approval of every paid and destructive change", async () => {
    const writer = await connect("write");
    const paid = await callTool(writer.token, "test_buy_server", {
      cents: 1,
    });
    expect(paid.isError).toBe(false);
    expect(paid.text).toContain('"status": "awaiting_approval"');
    expect(paid.text).toMatch(
      new RegExp(`${BASE_URL}/approvals/[0-9a-f-]{36}`),
    );

    const destructive = await callTool(writer.token, "test_delete_server", {
      server: "web-1",
    });
    expect(destructive.text).toContain('"status": "awaiting_approval"');
  });

  it("gives an agent the role of the person who connected it", async () => {
    const { workspace } = await createMember();
    const person = await identityPeople.createTestPerson();
    userIds.push(person.id);
    await identityPeople.addTestMember(workspace.id, person.id, "member");
    const token = relayToken({ userId: person.id, workspace });

    const free = await callTool(token, "test_rename_workspace", {
      name: "Member name",
    });
    expect(free.isError).toBe(true);
    expect(free.text).toContain("Only owners and admins");

    const asked = await callTool(token, "test_buy_server", { cents: 900 });
    expect(asked.isError).toBe(false);
    expect(asked.text).toContain("Only an owner or admin");
  });

  it("runs an approved plan only for the connection that created it", async () => {
    const member = await createMember();
    const first = relayToken(member, { connectionId: randomUUID() });
    const second = relayToken(member, {
      connectionId: randomUUID(),
      clientName: "Cursor",
    });

    const asked = await callTool(first, "test_buy_server", { cents: 900 });
    const planId = /approvals\/([0-9a-f-]{36})/.exec(asked.text)?.[1];
    if (!planId) throw new Error("Expected an approval link.");

    const early = await callTool(first, "execute_approved_plan", { planId });
    expect(early.isError).toBe(true);
    expect(early.text).toContain("waiting for approval");

    const approved = await approvePlan(db, {
      planId,
      workspace: member.workspace,
      user: { id: member.userId },
    });
    expect(approved.ok).toBe(true);

    const other = await callTool(second, "execute_approved_plan", { planId });
    expect(other.isError).toBe(true);
    expect(other.text).toContain("only run plans it created");

    const own = await callTool(first, "execute_approved_plan", { planId });
    expect(own.isError).toBe(false);
    expect(own.text).toContain('"serverId": 42');

    const status = await callTool(second, "get_plan_status", { planId });
    expect(status.text).toContain('"status": "executed"');
  });

  it("answers 401 without a relay token from Account", async () => {
    const member = await createMember();
    const past = new Date(Date.now() - 120_000);
    const refused = [
      null,
      "nope",
      relayToken(member, { app: "design" }),
      relayToken(member, {}, { now: past }),
      relayToken(member, {}, { secret: `${SECRET}-other` }),
    ];
    for (const token of refused) {
      const response = await post(token, toolsList);
      expect(response.status).toBe(401);
      expect(((await response.json()) as RpcResponse).error?.message).toContain(
        "account.soroi.dev/mcp",
      );
    }
    expect((await post(relayToken(member), toolsList)).status).toBe(200);
  });

  it("refuses a person who left the workspace", async () => {
    const writer = await connect("write");
    await identityPeople.removeTestMember(writer.workspace.id, writer.userId);

    const list = await post(writer.token, toolsList);
    expect(list.status).toBe(403);
    expect(((await list.json()) as RpcResponse).error?.message).toBe(
      "You are not a member of this workspace.",
    );

    const call = await callTool(writer.token, "get_workspace");
    expect(call.isError).toBe(true);
    expect(call.text).toBe("You are not a member of this workspace.");
  });

  it("refuses a workspace without Deploy", async () => {
    const member = await createMember();
    const soroi = await identityPeople.createSoroiWorkspace({
      id: member.userId,
      name: "Agent Owner",
    });
    soroiWorkspaceIds.push(soroi.id);
    const token = relayToken({ userId: member.userId, workspace: soroi });

    const list = await post(token, toolsList);
    expect(list.status).toBe(403);
    expect(((await list.json()) as RpcResponse).error?.message).toBe(
      "Soroi Deploy is not enabled for this workspace.",
    );

    const call = await callTool(token, "get_workspace");
    expect(call.isError).toBe(true);
    expect(call.text).toBe("Soroi Deploy is not enabled for this workspace.");
  });
});
