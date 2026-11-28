import type { ToolContext } from "~/features/mcp/server/tools";
import { beforeEach, describe, expect, it } from "vitest";
import {
  authenticateToken,
  createApiToken,
} from "~/features/api-tokens/server/service";
import { getDocument, listChanges } from "~/features/design/server/queries";
import { tools } from "~/features/mcp/server/tools";
import { db } from "~/platform/db";
import { resetDatabase, seedProject } from "~/platform/test-database";

async function context(): Promise<ToolContext & { projectId: string }> {
  const { projectId, userId, workspaceId } = await seedProject();
  const { token } = await createApiToken(db, {
    userId,
    workspaceId,
    name: "Claude Code",
    canWrite: true,
  });
  const actor = await authenticateToken(
    db,
    new Headers({ authorization: `Bearer ${token}` }),
  );
  if (!actor) throw new Error("token did not authenticate");
  return { db, token: actor, baseUrl: "http://localhost:3090", projectId };
}

function run(name: string, ctx: ToolContext, input: unknown) {
  const tool = tools.find((item) => item.name === name)!;
  return tool.run(ctx, tool.input.parse(input));
}

describe("MCP tools", () => {
  beforeEach(resetDatabase);

  it("stops a write that breaks the god mode rules", async () => {
    const ctx = await context();
    const result = await run("create_nodes", ctx, {
      project: "bakery",
      message: "Hero for the bakery home",
      nodes: [
        {
          type: "frame",
          name: "Hero",
          width: 390,
          height: 400,
          children: [
            {
              type: "text",
              content: "Elevate your mornings",
              fontFamily: "Inter",
            },
          ],
        },
      ],
    });
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result.data)).toContain("banned-font");
    expect(JSON.stringify(result.data)).toContain("filler-copy");
    expect((await getDocument(db, ctx.projectId)).nodes).toHaveLength(0);
  });

  it("writes a clean design with the message and the token in the change log", async () => {
    const ctx = await context();
    await run("set_tokens", ctx, {
      project: "bakery",
      colors: { ink: "#2b2420", paper: "#f6f1e9" },
      message: "Bakery palette",
    });
    const result = await run("create_nodes", ctx, {
      project: "bakery",
      message: "Order summary screen, task TSC-325",
      nodes: [
        {
          type: "frame",
          name: "Order summary",
          width: 390,
          height: 844,
          fill: "$paper",
          layout: { mode: "column", gap: 12, padding: [24, 20, 24, 20] },
          children: [
            {
              type: "text",
              content: "Rye loaf, 6.40 €",
              color: "$ink",
              fontFamily: "Fraunces",
            },
          ],
        },
      ],
    });
    expect(result.isError).toBeUndefined();
    const doc = await getDocument(db, ctx.projectId);
    expect(doc.nodes).toHaveLength(2);
    const [change] = await listChanges(db, ctx.projectId);
    expect(change).toMatchObject({
      source: "mcp",
      actor: "Mari Maasikas (Claude Code)",
      message: "Order summary screen, task TSC-325",
    });

    const code = await run("get_code", ctx, { project: "bakery" });
    expect(code.text).toContain("export function OrderSummary()");
    expect(code.text).toContain("bg-paper");
  });

  it("lets a project turn god mode off, but still stops unknown tokens", async () => {
    const ctx = await context();
    await db.execute(`update design.project set god_mode = false`);
    const loose = await run("create_nodes", ctx, {
      project: "bakery",
      message: "Loose sketch",
      nodes: [{ type: "text", content: "Hi", fontFamily: "Inter" }],
    });
    expect(loose.isError).toBeUndefined();
    const unknown = await run("create_nodes", ctx, {
      project: "bakery",
      message: "Sketch",
      nodes: [{ type: "rect", fill: "$brand" }],
    });
    expect(unknown.isError).toBe(true);
  });

  it("serves the house rules, the skill and the team rules in that order", async () => {
    const ctx = await context();
    await db.execute(
      `update design.project set design_rules = 'Prices show two decimals.'`,
    );
    const rules = await run("get_design_rules", ctx, { project: "bakery" });
    const house = rules.text.indexOf("# Kata house rules");
    const skill = rules.text.indexOf("# Design quality");
    const team = rules.text.indexOf("Prices show two decimals.");
    expect(house).toBeGreaterThanOrEqual(0);
    expect(skill).toBeGreaterThan(house);
    expect(team).toBeGreaterThan(skill);
    const topic = await run("get_design_rules", ctx, {
      project: "bakery",
      topic: "typography",
    });
    expect(topic.text.length).toBeGreaterThan(500);
  });
});
