import { randomUUID } from "node:crypto";
import type { RelayClaims } from "@soroi/mcp";
import { signRelayToken } from "@soroi/mcp";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { deck } from "~/features/decks/server/schema";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

// Account sends tools/list and tools/call as the first request, without initialize.
function rpc(method: string, params: Record<string, unknown>, token?: string) {
  return handleMcpRequest(
    new Request("http://slides.soroi.localhost/mcp", {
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

const workspaceId = randomUUID();

function claims(access: "read" | "write", app: "slides" | "notes" = "slides") {
  return {
    app,
    userId: randomUUID(),
    workspaceId,
    access,
    connectionId: randomUUID(),
    clientName: "Claude Code",
  } satisfies RelayClaims;
}

async function toolNames(response: Response) {
  expect(response.status).toBe(200);
  const body = (await response.json()) as {
    result: { tools: { name: string }[] };
  };
  return body.result.tools.map((tool) => tool.name);
}

async function call(name: string, args: Record<string, unknown>) {
  const token = signRelayToken(env.AUTH_SECRET, claims("write"));
  const response = await rpc("tools/call", { name, arguments: args }, token);
  const body = (await response.json()) as {
    result: { isError?: boolean; content: { text: string }[] };
  };
  return {
    isError: body.result.isError,
    text: body.result.content[0]?.text ?? "",
  };
}

afterAll(async () => {
  await db.delete(deck).where(eq(deck.workspaceId, workspaceId));
  await pool.end();
});

function json(text: string) {
  return JSON.parse(text.slice(text.indexOf("\n\n") + 2)) as {
    slides: {
      slide: number;
      id: string;
      name: string;
      elements: Record<string, unknown>[];
    }[];
  };
}

describe("MCP over the Soroi relay", () => {
  it("lists all tools for write access and hides write tools for read access", async () => {
    const write = signRelayToken(env.AUTH_SECRET, claims("write"));
    expect(await toolNames(await rpc("tools/list", {}, write))).toContain(
      "update_slide",
    );
    const read = signRelayToken(env.AUTH_SECRET, claims("read"));
    const names = await toolNames(await rpc("tools/list", {}, read));
    expect(names).toContain("get_deck");
    expect(names).not.toContain("create_deck");
    expect(names).not.toContain("delete_deck");
  });

  it("refuses calls without a relay token or with another app's token", async () => {
    expect((await rpc("tools/list", {})).status).toBe(401);
    const notes = signRelayToken(env.AUTH_SECRET, claims("write", "notes"));
    expect((await rpc("tools/list", {}, notes)).status).toBe(401);
  });

  it("creates a deck with slides and reads it back inside each slide", async () => {
    const created = await call("create_deck", {
      title: "Pitch",
      slides: [
        {
          name: "Title",
          elements: [
            {
              type: "text",
              x: 120,
              y: 400,
              text: "Tyres at home",
              fontSize: 96,
            },
          ],
        },
        {
          name: "How",
          elements: [
            {
              ref: "a",
              type: "rectangle",
              x: 120,
              y: 300,
              width: 400,
              height: 200,
              text: "Book",
            },
            {
              ref: "b",
              type: "rectangle",
              x: 900,
              y: 300,
              width: 400,
              height: 200,
              text: "We come",
            },
            {
              type: "arrow",
              x: 520,
              y: 400,
              points: [
                [0, 0],
                [380, 0],
              ],
              start: "a",
              end: "b",
            },
          ],
        },
      ],
    });
    expect(created.isError).toBeFalsy();

    const pitch = json((await call("get_deck", { deck: "pitch" })).text);
    expect(pitch.slides.map((slide) => slide.name)).toEqual(["Title", "How"]);
    expect(pitch.slides[0]!.elements[0]).toMatchObject({
      type: "text",
      x: 120,
      y: 400,
      text: "Tyres at home",
    });
    const how = pitch.slides[1]!.elements;
    expect(how.map((element) => element.text)).toEqual([
      "Book",
      "We come",
      undefined,
    ]);
    // Arrows point at the refs of the shapes, so the agent can send them back as they are.
    expect(how[2]).toMatchObject({
      start: how[0]!.ref,
      end: how[1]!.ref,
      x: 520,
    });
    expect((await call("search_decks", { query: "we come" })).text).toContain(
      '"title": "Pitch"',
    );
  });

  it("adds, replaces, moves and deletes slides", async () => {
    await call("create_deck", { title: "Plan" });
    await call("add_slides", {
      deck: "Plan",
      slides: [{ name: "Two" }, { name: "Three" }],
    });
    await call("add_slides", {
      deck: "Plan",
      slides: [{ name: "Between" }],
      after: 1,
    });
    let plan = json((await call("get_deck", { deck: "Plan" })).text);
    expect(plan.slides.map((slide) => slide.name)).toEqual([
      "Slide 1",
      "Between",
      "Two",
      "Three",
    ]);

    await call("update_slide", {
      deck: "Plan",
      slide: "Two",
      name: "2",
      elements: [{ type: "ellipse", x: 10, y: 10, text: "new" }],
    });
    await call("update_slide", {
      deck: "Plan",
      slide: "2",
      elements: [{ type: "diamond", x: 20, y: 20 }],
    });
    await call("move_slide", { deck: "Plan", slide: "Three", to: 1 });
    expect(
      (await call("delete_slide", { deck: "Plan", slide: "Between" })).isError,
    ).toBeFalsy();

    plan = json((await call("get_deck", { deck: "Plan" })).text);
    expect(plan.slides.map((slide) => slide.name)).toEqual([
      "Three",
      "Slide 1",
      "2",
    ]);
    expect(plan.slides[2]!.elements).toEqual([
      expect.objectContaining({ type: "diamond", x: 20, y: 20 }),
    ]);
    const missing = await call("update_slide", {
      deck: "Plan",
      slide: 9,
      name: "x",
    });
    expect(missing).toEqual({
      isError: true,
      text: "No slide 9. The deck has 3 slides.",
    });
  });

  it("deletes a deck", async () => {
    await call("create_deck", { title: "Draft" });
    expect((await call("delete_deck", { deck: "Draft" })).isError).toBeFalsy();
    expect((await call("get_deck", { deck: "Draft" })).isError).toBe(true);
  });
});
