import type { McpActor } from "~/features/mcp/server/mcp-actor";
import type { ToolContext } from "~/features/mcp/server/tools";
import { beforeEach, describe, expect, it } from "vitest";
import { tools } from "~/features/mcp/server/tools";
import { joinByToken, setShare } from "~/features/prototypes/server/service";
import { db } from "~/platform/db";
import { resetDatabase, seedPerson } from "~/platform/test-database";

const PAGE = "<!doctype html><html><body><h1>Hi</h1></body></html>";

function context(
  person: { userId: string; workspaceId: string },
  canWrite = true,
): ToolContext {
  const actor: McpActor = {
    ...person,
    userName: "Mari",
    clientName: "Claude Code",
    canWrite,
  };
  return { db, actor, baseUrl: "http://design.test" };
}

async function call(ctx: ToolContext, name: string, input: unknown) {
  const tool = tools.find((item) => item.name === name)!;
  return tool.run(ctx, tool.input.parse(input));
}

describe("MCP tools", () => {
  beforeEach(resetDatabase);

  it("creates a prototype with options and reads them back", async () => {
    const ctx = context(await seedPerson("mari"));
    const made = await call(ctx, "create_prototype", {
      title: "Hero",
      brief: "A hero",
      options: [{ html: PAGE }, { name: "Dark", html: PAGE }],
    });
    const data = made.data as {
      id: string;
      options: { id: string; name: string }[];
    };
    expect(data.options.map((item) => item.name)).toEqual(["Option A", "Dark"]);
    expect(made.text).toContain(`http://design.test/p/${data.id}`);

    const option = await call(ctx, "get_option", {
      option: data.options[0]!.id,
    });
    expect(option.text).toContain("<h1>Hi</h1>");
  });

  it("refuses an update made from an old version", async () => {
    const ctx = context(await seedPerson("mari"));
    const made = await call(ctx, "create_prototype", {
      title: "Hero",
      options: [{ html: PAGE }],
    });
    const optionId = (made.data as { options: { id: string }[] }).options[0]!
      .id;
    const first = await call(ctx, "update_option", {
      option: optionId,
      html: PAGE.replace("Hi", "One"),
      base_version: 1,
    });
    expect(first.isError).toBeFalsy();
    const stale = await call(ctx, "update_option", {
      option: optionId,
      html: PAGE.replace("Hi", "Two"),
      base_version: 1,
    });
    expect(stale.isError).toBe(true);
  });

  it("lets a guest's agent reach a shared prototype with the link's access", async () => {
    const owner = await seedPerson("mari");
    const friend = await seedPerson("jaan");
    const made = await call(context(owner), "create_prototype", {
      title: "Hero",
      options: [{ html: PAGE }],
    });
    const { id, options } = made.data as {
      id: string;
      options: { id: string }[];
    };
    const friendCtx = context(friend);

    expect(
      (await call(friendCtx, "get_prototype", { prototype: id })).isError,
    ).toBe(true);

    const links = await setShare(db, id, "view", true, owner.userId);
    await joinByToken(db, links.view!, friend);
    const listed = await call(friendCtx, "list_prototypes", {});
    expect(JSON.stringify(listed.data)).toContain("shared, view");
    const refused = await call(friendCtx, "update_option", {
      option: options[0]!.id,
      html: PAGE,
    });
    expect(refused.isError).toBe(true);

    const withEdit = await setShare(db, id, "edit", true, owner.userId);
    await joinByToken(db, withEdit.edit!, friend);
    const saved = await call(friendCtx, "add_options", {
      prototype: id,
      options: [{ html: PAGE }],
    });
    expect(saved.isError).toBeFalsy();

    await setShare(db, id, "edit", false, owner.userId);
    const gone = await call(friendCtx, "get_prototype", { prototype: id });
    expect(gone.isError).toBe(true);
  });
});
