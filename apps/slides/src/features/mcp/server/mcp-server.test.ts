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
  return JSON.parse(text.slice(text.lastIndexOf("\n\n{") + 2)) as {
    slides: { id: string; kind: string; title?: string }[];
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

  it("creates a deck from slide kinds and reads it back", async () => {
    const created = await call("create_deck", {
      title: "Pitch",
      slides: [
        { kind: "cover", title: "Tyres changed at your door" },
        {
          kind: "chart",
          title: "Bookings doubled after reminders",
          chart: {
            type: "bar",
            labels: ["Sep", "Oct"],
            series: [{ values: [41, 83] }],
            highlight: "Oct",
          },
          source: "Booking system",
        },
      ],
    });
    expect(created.isError).toBeFalsy();
    const pitch = json((await call("get_deck", { deck: "pitch" })).text);
    expect(pitch.slides.map((slide) => slide.kind)).toEqual(["cover", "chart"]);
    expect((await call("search_decks", { query: "doubled" })).text).toContain(
      '"title": "Pitch"',
    );
  });

  it("refuses slides that break the rules and saves nothing", async () => {
    const refused = await call("create_deck", {
      title: "Bad",
      slides: [
        {
          kind: "close",
          variant: "summary",
          title: "Thank you!",
          points: ["x"],
        },
      ],
    });
    expect(refused.isError).toBe(true);
    expect(refused.text).toContain("Slide 1: End on the decision");
    expect((await call("get_deck", { deck: "Bad" })).isError).toBe(true);
  });

  it("adds, replaces, moves and deletes slides", async () => {
    await call("create_deck", {
      title: "Plan",
      slides: [{ kind: "cover", title: "Plan" }],
    });
    await call("add_slides", {
      deck: "Plan",
      slides: [
        { kind: "statement", text: "Two" },
        { kind: "statement", text: "Three" },
      ],
    });
    await call("add_slides", {
      deck: "Plan",
      slides: [{ kind: "section", title: "Between" }],
      after: 1,
    });
    let plan = json((await call("get_deck", { deck: "Plan" })).text);
    expect(plan.slides.map((slide) => slide.kind)).toEqual([
      "cover",
      "section",
      "statement",
      "statement",
    ]);
    const two = plan.slides[2]!.id;
    await call("update_slide", {
      deck: "Plan",
      slide: two,
      content: { kind: "quote", quote: "We came on time.", name: "Mari" },
    });
    await call("move_slide", { deck: "Plan", slide: 4, to: 1 });
    expect(
      (await call("delete_slide", { deck: "Plan", slide: 3 })).isError,
    ).toBeFalsy();
    plan = json((await call("get_deck", { deck: "Plan" })).text);
    expect(plan.slides.map((slide) => slide.kind)).toEqual([
      "statement",
      "cover",
      "quote",
    ]);
    expect(plan.slides[2]!.id).toBe(two);
    const missing = await call("delete_slide", { deck: "Plan", slide: 9 });
    expect(missing).toEqual({
      isError: true,
      text: "No slide 9. The deck has 3 slides.",
    });
  });

  it("deletes a deck", async () => {
    await call("create_deck", {
      title: "Draft",
      slides: [{ kind: "cover", title: "Draft" }],
    });
    expect((await call("delete_deck", { deck: "Draft" })).isError).toBeFalsy();
    expect((await call("get_deck", { deck: "Draft" })).isError).toBe(true);
  });
});
