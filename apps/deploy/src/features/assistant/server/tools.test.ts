import { describe, expect, it } from "vitest";
import {
  buildAssistantTools,
  toModelTools,
  toolInputSchema,
} from "~/features/assistant/server/tools";
import {
  buildTools,
  toolNameOf,
  registeredTools,
} from "~/features/mcp/server/tool-registry";
import { operationRegistry } from "~/features/operations/server/registry";

const tools = buildAssistantTools(operationRegistry);

describe("assistant tools", () => {
  it("converts every tool's zod input to a JSON Schema object", () => {
    expect(tools.length).toBeGreaterThan(10);
    for (const tool of tools) {
      const schema = toolInputSchema(tool);
      expect(schema.type, tool.name).toBe("object");
      expect(schema, tool.name).not.toHaveProperty("$schema");
      expect(JSON.parse(JSON.stringify(schema)), tool.name).toEqual(schema);
    }
  });

  it("converts every registered MCP tool, including ones the chat skips", () => {
    for (const tool of buildTools(operationRegistry, registeredTools)) {
      expect(toolInputSchema(tool).type, tool.name).toBe("object");
    }
  });

  it("keeps optional fields with defaults out of required", () => {
    const create = tools.find((tool) => tool.name === "server_create");
    if (!create) throw new Error("server_create is missing.");
    const schema = toolInputSchema(create);
    expect(schema.required).toContain("sshKeyIds");
    expect(schema.required).not.toContain("backups");
  });

  it("offers every operation as a write tool and the read tools", () => {
    const names = tools.map((tool) => tool.name);
    for (const operation of operationRegistry.values()) {
      // A hand-written tool wraps it, e.g. set_app_env for app.set_env.
      if (operation.hiddenFromTools) continue;
      const name = toolNameOf(operation);
      expect(names).toContain(name);
      expect(tools.find((tool) => tool.name === name)?.access).toBe("write");
    }
    expect(names).toContain("list_servers");
    expect(names).toEqual(
      expect.arrayContaining([
        "create_database",
        "trigger_backup",
        "restore_database",
      ]),
    );
    expect(names).toContain("get_month_cost");
    expect(names).toContain("get_plan_status");
  });

  it("never offers approve, reject or execute", () => {
    const names = tools.map((tool) => tool.name);
    expect(names).not.toContain("execute_approved_plan");
    for (const name of names) expect(name).not.toMatch(/approve|reject/);
  });

  it("names tools uniquely and in a stable order", () => {
    const names = toModelTools(tools).map((tool) => tool.name);
    expect(new Set(names).size).toBe(names.length);
    expect(toModelTools(buildAssistantTools(operationRegistry))).toEqual(
      toModelTools(tools),
    );
  });
});
