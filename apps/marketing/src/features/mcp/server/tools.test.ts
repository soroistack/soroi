import { randomUUID } from "node:crypto";
import type { ToolContext } from "~/features/mcp/server/tools";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { tools } from "~/features/mcp/server/tools";
import { getPost, openRequest } from "~/features/posts/server/service";
import { db, pool } from "~/platform/db";
import { post } from "~/platform/schema";

function contextFor(workspaceId: string): ToolContext {
  return {
    db,
    baseUrl: "http://marketing.soroi.localhost:3120",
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
  layout: "poster",
  font: "archivo",
  align: "left",
  size: "xl",
  uppercase: true,
  decor: "stripes",
  background: "#111412",
  background2: null,
  ink: "#151515",
  accent: "#d7ff3f",
  accentInk: "#111412",
};

const copy = { headline: "Acme 2.0 is here", body: "", cta: "See more" };

beforeEach(async () => {
  await db.delete(post);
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
    // Dark ink on a dark background is fixed on the way in.
    expect(detail.designs[0]!.spec.ink).toBe("#ffffff");
    expect(detail.copies[0]!.headline).toBe("Acme 2.0 is here");
    expect(detail.post.request).toBeNull();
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

  it("answers a team request and closes it", async () => {
    const created = await call(ctx, "create_post", {
      title: "Request",
      brand: "",
      brief: "",
      link: "",
      designs: [design],
      copies: [copy],
    });
    const { id } = created.data as { id: string };
    const baseId = (await getPost(db, ctx.token.workspaceId, id))!.designs[0]!
      .id;
    await openRequest(db, id, {
      kind: "variants",
      instruction: "calmer",
      designId: baseId,
    });
    const open = await call(ctx, "list_requests", {});
    const [request] = open.data as {
      post_id: string;
      kind: string;
      base_design: { id: string };
    }[];
    expect(request?.post_id).toBe(id);
    expect(request?.base_design.id).toBe(baseId);
    await call(ctx, "add_designs", {
      post_id: id,
      designs: [design, design, design],
      based_on: baseId,
      note: "calmer",
    });
    expect((await call(ctx, "list_requests", {})).text).toBe(
      "No open requests.",
    );
  });
});
