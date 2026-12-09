import { randomUUID } from "node:crypto";
import type { RelayClaims } from "@soroi/mcp";
import type { Member } from "~/features/nodes/server/service";
import { signRelayToken } from "@soroi/mcp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { listSharedWithMe } from "~/features/nodes/server/service";
import {
  dropWorkspace,
  makeWorkspace,
} from "~/features/nodes/server/test-people";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

let workspaceId = "";
let ann: Member;
let ben: Member;

beforeAll(async () => {
  const team = await makeWorkspace(["Ann", "Ben"]);
  workspaceId = team.workspaceId;
  [ann, ben] = team.people as [Member, Member];
});

afterAll(async () => {
  await dropWorkspace(workspaceId);
  await pool.end();
});

// Account sends tools/list and tools/call as the first request, without initialize.
function rpc(method: string, params: Record<string, unknown>, token?: string) {
  return handleMcpRequest(
    new Request("http://files.soroi.localhost/mcp", {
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

function claims(
  access: "read" | "write",
  app: "files" | "docs" = "files",
): RelayClaims {
  return {
    app,
    userId: ann.userId,
    workspaceId,
    access,
    connectionId: randomUUID(),
    clientName: "Claude Code",
  };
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
  const text = body.result.content[0]?.text ?? "";
  const json = text.indexOf("\n\n{");
  return {
    isError: body.result.isError,
    text,
    data: (json >= 0 ? JSON.parse(text.slice(json + 2)) : null) as Record<
      string,
      unknown
    >,
  };
}

describe("MCP over the Soroi relay", () => {
  it("lists all tools for write access and hides write tools for read access", async () => {
    const write = signRelayToken(env.AUTH_SECRET, claims("write"));
    expect(await toolNames(await rpc("tools/list", {}, write))).toEqual([
      "list_files",
      "search_files",
      "read_file",
      "upload_file",
      "create_folder",
      "share_file",
    ]);
    const read = signRelayToken(env.AUTH_SECRET, claims("read"));
    expect(await toolNames(await rpc("tools/list", {}, read))).toEqual([
      "list_files",
      "search_files",
      "read_file",
    ]);
  });

  it("refuses calls without a relay token or with another app's token", async () => {
    expect((await rpc("tools/list", {})).status).toBe(401);
    const docs = signRelayToken(env.AUTH_SECRET, claims("write", "docs"));
    expect((await rpc("tools/list", {}, docs)).status).toBe(401);
  });

  it("uploads into a folder path, reads it back, finds it and shares it", async () => {
    const uploaded = await call("upload_file", {
      name: "plan.md",
      folder: "Clients/Acme",
      text: "# Plan\n\nShip it.",
    });
    expect(uploaded.isError).toBeFalsy();
    const id = uploaded.data.id as string;

    const listed = await call("list_files", { folder: "Clients/Acme" });
    expect(listed.text).toMatch(/^Acme: 1 items/);

    const read = await call("read_file", { file: id });
    expect(read.text).toContain("Ship it.");

    const found = await call("search_files", { query: "plan" });
    expect(
      (found.data.files as { name: string; folder: string }[]).map((row) => [
        row.name,
        row.folder,
      ]),
    ).toEqual([["plan.md", "Clients / Acme"]]);

    const shared = await call("share_file", {
      id,
      link: "view",
      person: "Ben",
      role: "edit",
    });
    expect(shared.data.link).toMatch(/\/s\/[\w-]+$/);
    expect(
      (await listSharedWithMe(db, ben)).map((row) => [row.name, row.role]),
    ).toEqual([["plan.md", "edit"]]);
  });

  it("saves binary files from base64 and replaces a file's content", async () => {
    const png = await call("upload_file", {
      name: "dot.png",
      base64: Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString("base64"),
    });
    const read = await call("read_file", { file: png.data.id });
    expect(read.text).toMatch(/image\/png, 4 B/);

    const text = await call("upload_file", { name: "todo.txt", text: "one" });
    await call("upload_file", {
      name: "todo.txt",
      text: "two",
      replace: text.data.id,
    });
    expect((await call("read_file", { file: text.data.id })).text).toContain(
      "two",
    );
  });
});
