import { describe, expect, test } from "vitest";
import { client } from "../harness/api";
import { useServer } from "../harness/server";

// Self-hosted PlainGit has no MCP. Soroi Git serves its tools only through the Soroi MCP (suite-mcp.test.ts).

const server = useServer();

describe("MCP in self-hosted mode", () => {
  test("/mcp answers 404 with or without an access token", async () => {
    const alice = await server.newUser("alice");
    const body = { jsonrpc: "2.0", id: 1, method: "tools/list" };
    const anon = await client(server.url).post("/mcp", body);
    expect(anon.status).toBe(404);
    expect(anon.json.error.message).toMatch(/soroi/i);
    expect((await client(server.url, alice.token).post("/mcp", body)).status).toBe(404);
    expect((await client(server.url, alice.token).post("/mcp", { ...body, method: "initialize", params: {} })).status).toBe(404);
  });
});
