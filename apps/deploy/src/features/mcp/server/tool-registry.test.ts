import type { McpToolContext } from "~/features/mcp/server/define-mcp-tool";
import type { WorkspaceRow } from "~/features/operations/server/define-operation";
import type { DbOrTx } from "~/platform/db";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { z } from "zod/v4";
import { coreTools, getWorkspaceTool } from "~/features/mcp/server/core-tools";
import { defineMcpTool } from "~/features/mcp/server/define-mcp-tool";
import { createDokkrMcpServer } from "~/features/mcp/server/mcp-server";
import { actorFromRelay } from "~/features/mcp/server/relay-actor";
import {
  buildTools,
  operationToolName,
  toolsForScope,
} from "~/features/mcp/server/tool-registry";
import {
  defineOperation,
  FREE,
} from "~/features/operations/server/define-operation";
import { defaultGuards } from "~/features/operations/server/guards";
import { createRegistry } from "~/features/operations/server/registry";
import { testRenameWorkspace } from "~/features/operations/server/test-operations";

const deleteServer = defineOperation({
  name: "server.delete",
  description: "Test operation.",
  input: z.object({ serverId: z.number().int() }),
  plan: (_ctx, input) =>
    Promise.resolve({
      summary: `Delete server ${input.serverId}`,
      effects: [`Delete server ${input.serverId}`],
      destructive: true,
      paid: false,
      cost: FREE,
      subject: { type: "workspace", id: null, label: "test" },
    }),
  execute: () => Promise.resolve({ deleted: true }),
});

const registry = createRegistry([testRenameWorkspace, deleteServer]);
const tools = buildTools(registry, coreTools);

const echo = defineMcpTool({
  name: "echo",
  title: "Echo",
  description: "Echoes the text.",
  access: "read",
  input: z.object({ text: z.string() }),
  run: (_ctx, input) => Promise.resolve({ text: input.text }),
});

const explode = defineMcpTool({
  name: "explode",
  title: "Explode",
  description: "Fails.",
  access: "write",
  input: z.object({}),
  run: () => Promise.reject(new Error("db password is hunter2")),
});

function context(scope: "read" | "write"): McpToolContext {
  return {
    db: {} as DbOrTx,
    workspace: { id: "w1", name: "Test" } as WorkspaceRow,
    actor: actorFromRelay({
      userId: "u1",
      connectionId: "c1",
      access: scope,
      clientName: "Claude Code",
    }),
    baseUrl: "https://dokkr.test",
    operations: { registry, guards: defaultGuards },
  };
}

async function connect(scope: "read" | "write") {
  const server = createDokkrMcpServer(context(scope), [echo, explode]);
  const client = new Client({ name: "test", version: "1.0.0" });
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport),
  ]);
  return client;
}

describe("MCP tool registry", () => {
  it("names operation tools in snake_case", () => {
    expect(operationToolName("test.rename_workspace")).toBe(
      "test_rename_workspace",
    );
    expect(operationToolName("sshKey.create")).toBe("ssh_key_create");
    expect(operationToolName("floating-ip.assign")).toBe("floating_ip_assign");
  });

  it("turns every operation into a write tool with its input schema", () => {
    const rename = tools.find((tool) => tool.name === "test_rename_workspace");
    expect(rename?.access).toBe("write");
    expect(rename?.input).toBe(testRenameWorkspace.input);
    expect(rename?.description).toContain(testRenameWorkspace.description);
    expect(tools.find((tool) => tool.name === "server_delete")?.access).toBe(
      "write",
    );
  });

  it("lists only read tools for read-only connections", () => {
    const read = toolsForScope(tools, "read").map((tool) => tool.name);
    expect(read).toEqual([
      "get_workspace",
      "list_locations",
      "list_audit_events",
      "list_pending_approvals",
      "get_plan_status",
    ]);
    const write = toolsForScope(tools, "write").map((tool) => tool.name);
    expect(write).toContain("test_rename_workspace");
    expect(write).toContain("execute_approved_plan");
  });

  it("hides operations that a hand-written tool wraps", () => {
    const wrapped = defineOperation({
      ...testRenameWorkspace,
      name: "app.set_env",
      hiddenFromTools: true,
    });
    const names = buildTools(
      createRegistry([testRenameWorkspace, wrapped]),
      [],
    ).map((tool) => tool.name);
    expect(names).toContain("test_rename_workspace");
    expect(names).not.toContain("app_set_env");
  });

  it("never exposes approve or reject", () => {
    for (const tool of tools) {
      expect(tool.name).not.toMatch(/approve_plan|reject/);
    }
  });

  it("refuses a tool name registered twice", () => {
    expect(() =>
      buildTools(registry, [...coreTools, getWorkspaceTool]),
    ).toThrow(/registered twice/);
  });
});

describe("MCP server", () => {
  it("lists and runs tools by scope", async () => {
    const reader = await connect("read");
    const { tools: listed } = await reader.listTools();
    expect(listed.map((tool) => tool.name)).toEqual(["echo"]);
    expect(listed[0]?.inputSchema.properties).toHaveProperty("text");

    const echoed = await reader.callTool({
      name: "echo",
      arguments: { text: "hi" },
    });
    expect(echoed.content).toEqual([{ type: "text", text: "hi" }]);

    const refused = await reader.callTool({ name: "explode", arguments: {} });
    expect(refused.isError).toBe(true);
  });

  it("hides the raw error message of a failing tool", async () => {
    const writer = await connect("write");
    const { tools: listed } = await writer.listTools();
    expect(listed.map((tool) => tool.name)).toEqual(["echo", "explode"]);
    const failed = await writer.callTool({ name: "explode", arguments: {} });
    expect(failed.isError).toBe(true);
    expect(JSON.stringify(failed.content)).not.toContain("hunter2");
  });
});
