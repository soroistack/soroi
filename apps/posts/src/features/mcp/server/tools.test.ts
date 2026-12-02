import { randomUUID } from "node:crypto";
import type { ToolContext } from "~/features/mcp/server/tools";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { tools } from "~/features/mcp/server/tools";
import { stepDesign } from "~/features/posts/server/history";
import { getPost } from "~/features/posts/server/service";
import { db, pool } from "~/platform/db";
import { language, post } from "~/platform/schema";

function contextFor(workspaceId: string): ToolContext {
  return {
    db,
    baseUrl: "http://posts.soroi.localhost:3120",
    token: {
      id: randomUUID(),
      userId: randomUUID(),
      workspaceId,
      userName: "Agent",
      lastUsedAt: null,
    },
  };
}

function call(ctx: ToolContext, name: string, input: unknown) {
  const tool = tools.find((item) => item.name === name)!;
  return tool.run(ctx, tool.input.parse(input));
}

const ctx = contextFor(randomUUID());
const design = {
  name: "Lime poster",
  background: "#111412",
  nodes: [
    {
      type: "shape" as const,
      shape: "ellipse" as const,
      x: 600,
      y: 900,
      w: 600,
      h: 600,
      fill: "#d7ff3f",
    },
    {
      type: "text" as const,
      bind: "headline" as const,
      x: 80,
      y: 150,
      w: 900,
      h: 300,
      size: 140,
      color: "#f4f1ea",
    },
  ],
};

const copy = { headline: "Acme 2.0 is here", body: "", cta: "See more" };

beforeEach(async () => {
  await db.delete(post);
  await db.delete(language);
});

afterAll(async () => {
  await db.delete(post);
  await pool.end();
});

describe("MCP tools", () => {
  it("creates a post with the agent's own designs and copies", async () => {
    const result = await call(ctx, "create_post", {
      title: "Launch 2.0",
      brand: "Acme",
      brief: "",
      link: "",
      designs: [design],
      copies: [
        {
          headline: "Acme 2.0 is here",
          body: "Twice as fast.",
          cta: "See what's new",
        },
      ],
    });
    const { id } = result.data as { id: string };
    const detail = (await getPost(db, ctx.token.workspaceId, id))!;
    expect(detail.designs).toHaveLength(1);
    // Ids and defaults are filled in on the way in.
    expect(
      detail.designs[0]!.spec.nodes.every((node) => node.id.length > 0),
    ).toBe(true);
    expect(detail.designs[0]!.spec.base).toBe("instagram-portrait");
    expect(detail.copies[0]!.headline).toBe("Acme 2.0 is here");
  });

  it("adds an iterated round and checks based_on", async () => {
    const created = await call(ctx, "create_post", {
      title: "Launch",
      brand: "",
      brief: "",
      link: "",
      designs: [design],
      copies: [copy],
    });
    const { id } = created.data as { id: string };
    const baseId = (await getPost(db, ctx.token.workspaceId, id))!.designs[0]!
      .id;
    const bad = await call(ctx, "add_designs", {
      post_id: id,
      designs: [design],
      based_on: randomUUID(),
    });
    expect(bad.isError).toBe(true);
    const ok = await call(ctx, "add_designs", {
      post_id: id,
      designs: [design, design],
      based_on: baseId,
      note: "calmer",
    });
    expect(ok.isError).toBeUndefined();
    const detail = (await getPost(db, ctx.token.workspaceId, id))!;
    expect(
      detail.designs.filter(
        (row) => row.round === 2 && row.parentId === baseId,
      ),
    ).toHaveLength(2);
  });

  it("does not see posts of another workspace", async () => {
    const created = await call(ctx, "create_post", {
      title: "Secret",
      brand: "",
      brief: "",
      link: "",
      designs: [design],
      copies: [copy],
    });
    const { id } = created.data as { id: string };
    const other = contextFor(randomUUID());
    expect((await call(other, "get_post", { post_id: id })).isError).toBe(true);
    expect(
      (
        await call(other, "add_copies", {
          post_id: id,
          copies: [{ headline: "x", body: "", cta: "y" }],
        })
      ).isError,
    ).toBe(true);
    expect((await call(other, "list_posts", {})).text).toBe("No posts yet.");
  });

  it("needs a first round to create a post", () => {
    const tool = tools.find((item) => item.name === "create_post")!;
    expect(
      tool.input.safeParse({ title: "x", brand: "", brief: "", link: "" })
        .success,
    ).toBe(false);
  });

  it("changes a design and a copy in place", async () => {
    const created = await call(ctx, "create_post", {
      title: "Edit me",
      brand: "",
      brief: "",
      link: "",
      designs: [design],
      copies: [copy],
    });
    const { id } = created.data as { id: string };
    const detail = (await getPost(db, ctx.token.workspaceId, id))!;
    const designId = detail.designs[0]!.id;
    const copyId = detail.copies[0]!.id;
    await call(ctx, "update_design", {
      post_id: id,
      design_id: designId,
      spec: { ...design, name: "Calmer" },
    });
    await call(ctx, "update_copy", {
      post_id: id,
      copy_id: copyId,
      copy: { headline: "Shorter", body: "", cta: "Go" },
    });
    const after = (await getPost(db, ctx.token.workspaceId, id))!;
    expect(after.designs).toHaveLength(1);
    expect(after.designs[0]!.spec.name).toBe("Calmer");
    expect(after.copies[0]!.headline).toBe("Shorter");
    // The team can take the agent's change back in the editor.
    const undone = await stepDesign(db, id, designId, "undo");
    expect(undone?.spec.name).toBe("Lime poster");
    const other = contextFor(randomUUID());
    expect(
      (
        await call(other, "update_design", {
          post_id: id,
          design_id: designId,
          spec: design,
        })
      ).isError,
    ).toBe(true);
  });

  it("saves a design language and sets it on a post", async () => {
    const saved = await call(ctx, "save_language", {
      language: {
        name: "House",
        colors: {
          background: "#f0eae1",
          surface: "#fbfaf8",
          ink: "#1a1816",
          muted: "#5b544d",
          accent: "#ff6e00",
          accentInk: "#1a1816",
        },
        headlineFont: "sofia-condensed",
        bodyFont: "geist",
        radius: 40,
        footer: "",
        voice: "",
        rules: "",
      },
    });
    const { id: languageId } = saved.data as { id: string };
    const created = await call(ctx, "create_post", {
      title: "Styled",
      brand: "",
      brief: "",
      link: "",
      designs: [design],
      copies: [copy],
    });
    const { id } = created.data as { id: string };
    await call(ctx, "set_post_language", {
      post_id: id,
      language_id: languageId,
    });
    expect((await getPost(db, ctx.token.workspaceId, id))!.language?.name).toBe(
      "House",
    );
    const listed = await call(ctx, "list_languages", {});
    expect((listed.data as unknown[]).length).toBe(1);
  });
});
