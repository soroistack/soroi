import type { McpActor } from "~/features/mcp/server/mcp-actor";
import type { ToolContext } from "~/features/mcp/server/tools";
import { beforeEach, describe, expect, it } from "vitest";
import { LIMITS, resetLimits } from "~/features/mcp/server/rate-limit";
import { tools } from "~/features/mcp/server/tools";
import { joinByToken, setShare } from "~/features/prototypes/server/service";
import { db } from "~/platform/db";
import { resetDatabase, seedPerson } from "~/platform/test-database";

const BUTTON = `export function Button({ children }: { children: string }) {
  return <button className="rounded-full px-4">{children}</button>;
}`;
const HOME = `import { Button } from "./components/Button";
export default function Home() {
  return <main className="p-8"><Button>Order</Button></main>;
}`;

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
  beforeEach(() => {
    resetLimits();
    return resetDatabase();
  });

  it("creates a board in one push and reads it back whole", async () => {
    const ctx = context(await seedPerson("mari"));
    const made = await call(ctx, "push_board", {
      title: "Bakery",
      styles: "@theme { --color-crust: #f5e9d8; }",
      components: [{ name: "Button", code: BUTTON }],
      screens: [
        { name: "Home", code: HOME, section: "Desktop" },
        { name: "Home, phone", code: HOME, width: 390, height: 844 },
      ],
    });
    expect(made.isError).toBeFalsy();
    const { id, version } = made.data as { id: string; version: number };
    expect(made.text).toContain(`http://design.test/p/${id}`);

    const board = await call(ctx, "get_board", { board: id });
    const data = board.data as {
      version: number;
      styles: string;
      components: { name: string }[];
      screens: { name: string; width: number; height: number | null }[];
    };
    expect(data.version).toBe(version);
    expect(data.styles).toContain("--color-crust");
    expect(data.components.map((item) => item.name)).toEqual(["Button"]);
    expect(data.screens).toMatchObject([
      { name: "Home", width: 1440, height: null },
      { name: "Home, phone", width: 390, height: 844 },
    ]);
  });

  it("saves nothing when a file does not compile or imports something missing", async () => {
    const ctx = context(await seedPerson("mari"));
    const made = await call(ctx, "push_board", {
      title: "Bakery",
      screens: [
        { name: "Broken", code: "export default function () { return <div; }" },
        { name: "Home", code: HOME },
        {
          name: "Icons",
          code: 'import { Bell } from "lucide-react";\nexport default () => <Bell />;',
        },
      ],
    });
    expect(made.isError).toBe(true);
    expect(made.text).toContain('Screen "Broken"');
    expect(made.text).toContain('the component "Button"');
    expect(made.text).toContain('imports "lucide-react"');
    const listed = await call(ctx, "list_boards", {});
    expect(listed.data).toEqual([]);
  });

  it("changes screens by name, keeps the rest, and refuses an old base version", async () => {
    const ctx = context(await seedPerson("mari"));
    const made = await call(ctx, "push_board", {
      title: "Bakery",
      components: [{ name: "Button", code: BUTTON }],
      screens: [
        { name: "Home", code: HOME },
        { name: "Order", code: HOME },
      ],
    });
    const { id, version } = made.data as { id: string; version: number };
    const pushed = await call(ctx, "push_board", {
      board: id,
      base_version: version,
      screens: [{ name: "Cart", code: HOME }],
      remove_screens: ["Order"],
      screen_order: ["Cart", "Home"],
    });
    expect(pushed.isError).toBeFalsy();
    const board = await call(ctx, "get_board", { board: id });
    const names = (board.data as { screens: { name: string }[] }).screens.map(
      (item) => item.name,
    );
    expect(names).toEqual(["Cart", "Home"]);

    const stale = await call(ctx, "push_board", {
      board: id,
      base_version: version,
      screens: [{ name: "Home", code: HOME }],
    });
    expect(stale.isError).toBe(true);
  });

  it("rate limits pushes per person", async () => {
    const ctx = context(await seedPerson("mari"));
    for (let index = 0; index < LIMITS.write; index += 1)
      await call(ctx, "push_board", { title: `Board ${index}` });
    const refused = await call(ctx, "push_board", { title: "One more" });
    expect(refused.isError).toBe(true);
    expect(refused.text).toContain("push the whole board once");
  });

  it("lets a guest's agent reach a shared board with the link's access", async () => {
    const owner = await seedPerson("mari");
    const friend = await seedPerson("jaan");
    const made = await call(context(owner), "push_board", {
      title: "Bakery",
      components: [{ name: "Button", code: BUTTON }],
      screens: [{ name: "Home", code: HOME }],
    });
    const { id } = made.data as { id: string };
    const friendCtx = context(friend);

    expect((await call(friendCtx, "get_board", { board: id })).isError).toBe(
      true,
    );

    const links = await setShare(db, id, "view", true, owner.userId);
    await joinByToken(db, links.view!, friend);
    const listed = await call(friendCtx, "list_boards", {});
    expect(JSON.stringify(listed.data)).toContain("shared, view");
    const refused = await call(friendCtx, "push_board", {
      board: id,
      screens: [{ name: "Home", code: HOME }],
    });
    expect(refused.isError).toBe(true);

    const withEdit = await setShare(db, id, "edit", true, owner.userId);
    await joinByToken(db, withEdit.edit!, friend);
    const saved = await call(friendCtx, "push_board", {
      board: id,
      screens: [{ name: "Cart", code: HOME }],
    });
    expect(saved.isError).toBeFalsy();

    await setShare(db, id, "edit", false, owner.userId);
    const gone = await call(friendCtx, "get_board", { board: id });
    expect(gone.isError).toBe(true);
  });
});
