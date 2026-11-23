import { describe, expect, test } from "vitest";
import { client, expectStatus } from "../harness/api";
import { commit, git, pushedRepo } from "../harness/git";
import { protocolRunner } from "../harness/runner";
import { useServer, type User } from "../harness/server";
import { waitFor } from "../harness/wait";

const server = useServer();

let nextId = 1;

async function rpc(token: string | undefined, method: string, params?: unknown) {
  return client(server.url, token).post("/mcp", { jsonrpc: "2.0", id: nextId++, method, params });
}

async function callTool(user: User, name: string, args: Record<string, unknown> = {}) {
  const res = expectStatus(await rpc(user.token, "tools/call", { name, arguments: args }), 200);
  expect(res.jsonrpc).toBe("2.0");
  const result = res.result;
  expect(result.content[0].type).toBe("text");
  return { text: result.content[0].text as string, isError: result.isError === true };
}

const toolNames = [
  "whoami", "list_repos", "get_repo", "read_file", "list_merge_requests", "get_merge_request", "create_merge_request",
  "comment_on_merge_request", "merge_merge_request", "list_pipelines", "get_pipeline", "run_pipeline", "retry_pipeline",
  "cancel_pipeline", "get_job_log", "list_workspaces",
];

describe("protocol", () => {
  test("without a valid token the endpoint answers 401", async () => {
    const anon = await rpc(undefined, "initialize", {});
    expect(anon.status).toBe(401);
    expect(anon.headers.get("www-authenticate")).toMatch(/^Bearer/);
    expect((await rpc("pgt_wrong", "initialize", {})).status).toBe(401);
  });

  test("initialize, ping, notifications and unknown methods", async () => {
    const alice = await server.newUser("alice");
    const init = expectStatus(await rpc(alice.token, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } }), 200);
    expect(init.result.protocolVersion).toBe("2025-06-18");
    expect(init.result.capabilities.tools).toBeDefined();
    expect(init.result.serverInfo.name).toBeTruthy();
    const older = expectStatus(await rpc(alice.token, "initialize", { protocolVersion: "2025-03-26" }), 200);
    expect(older.result.protocolVersion).toBe("2025-03-26");

    expect(expectStatus(await rpc(alice.token, "ping"), 200).result).toEqual({});
    const note = await client(server.url, alice.token).post("/mcp", { jsonrpc: "2.0", method: "notifications/initialized" });
    expect(note.status).toBe(202);
    expect(expectStatus(await rpc(alice.token, "no/such/method"), 200).error.code).toBe(-32601);
    const bad = await client(server.url, alice.token).post("/mcp", "{not json", { contentType: "application/json" });
    expect(bad.json.error.code).toBe(-32700);
    expect((await client(server.url, alice.token).get("/mcp")).status).toBe(405);
  });

  test("tools/list names every tool with an input schema", async () => {
    const alice = await server.newUser("alice");
    const tools = expectStatus(await rpc(alice.token, "tools/list"), 200).result.tools as any[];
    expect(tools.map((t) => t.name).sort()).toEqual([...toolNames].sort());
    for (const t of tools) {
      expect(t.description, t.name).toBeTruthy();
      expect(t.inputSchema.type, t.name).toBe("object");
    }
    expect(tools.find((t) => t.name === "read_file").inputSchema.required).toEqual(expect.arrayContaining(["repo", "path"]));
  });
});

describe("tools", () => {
  test("read code and work on a merge request as the token's user", async () => {
    const alice = await server.newUser("alice");
    const r = await pushedRepo(server, alice, "app", { "README.md": "# app\n", "src/main.go": "package main\n" });
    await git(r.dir, "checkout", "-q", "-b", "feature");
    await commit(r.dir, { "src/main.go": "package main\n\nfunc main() {}\n" }, "add main");
    await git(r.dir, "push", "-q", r.remote, "feature");

    expect((await callTool(alice, "whoami")).text).toContain(alice.username);
    expect((await callTool(alice, "list_repos")).text).toContain(r.repo.fullName);
    expect((await callTool(alice, "get_repo", { repo: r.repo.fullName })).text).toContain(r.repo.cloneHttp);
    expect((await callTool(alice, "read_file", { repo: r.repo.fullName, path: "src/main.go" })).text).toBe("package main\n");
    expect((await callTool(alice, "read_file", { repo: r.repo.fullName, path: "src/main.go", ref: "feature" })).text).toContain("func main()");
    expect((await callTool(alice, "list_workspaces")).text).toContain(alice.username);

    const created = await callTool(alice, "create_merge_request", { repo: r.repo.fullName, title: "Add main", source_branch: "feature" });
    expect(created.isError, created.text).toBe(false);
    expect(expectStatus(await alice.api.get(`/api/v1/repos/${r.repo.fullName}/merge_requests/1`), 200).title).toBe("Add main");
    expect((await callTool(alice, "comment_on_merge_request", { repo: r.repo.fullName, number: 1, body: "From an agent" })).isError).toBe(false);
    expect((await callTool(alice, "get_merge_request", { repo: r.repo.fullName, number: 1 })).text).toContain("From an agent");
    expect((await callTool(alice, "list_merge_requests", { repo: r.repo.fullName, state: "open" })).text).toContain("Add main");

    const merged = await callTool(alice, "merge_merge_request", { repo: r.repo.fullName, number: 1, squash: true, delete_source: true });
    expect(merged.isError, merged.text).toBe(false);
    const mr = expectStatus(await alice.api.get(`/api/v1/repos/${r.repo.fullName}/merge_requests/1`), 200);
    expect(mr.state).toBe("merged");
    expect(await git(r.dir, "ls-remote", r.remote)).not.toContain("refs/heads/feature");
  });

  test("pipelines and job logs", async () => {
    const alice = await server.newUser("alice");
    const runner = await protocolRunner(server, alice, "mcp-1");
    const r = await pushedRepo(server, alice, "ci", { ".plaingit-ci.yml": "test:\n  stage: test\n  script: npm test\n" });
    const list = await waitFor(async () => {
      const t = await callTool(alice, "list_pipelines", { repo: r.repo.fullName });
      return JSON.parse(t.text).length ? JSON.parse(t.text) : undefined;
    }, { what: "a pipeline" });
    const job = await runner.next();
    expectStatus(await runner.log(job, "npm ERR! test failed\n"), 200);
    expectStatus(await runner.finish(job, "failed"), 200);

    expect((await callTool(alice, "get_pipeline", { repo: r.repo.fullName, id: list[0].id })).text).toContain('"failed"');
    expect((await callTool(alice, "get_job_log", { repo: r.repo.fullName, job_id: job.id })).text).toContain("npm ERR! test failed");
    const retried = JSON.parse((await callTool(alice, "retry_pipeline", { repo: r.repo.fullName, id: list[0].id })).text);
    expect(retried.id).not.toBe(list[0].id);
    expect(JSON.parse((await callTool(alice, "cancel_pipeline", { repo: r.repo.fullName, id: retried.id })).text).state).toBe("canceled");
    expect(JSON.parse((await callTool(alice, "run_pipeline", { repo: r.repo.fullName })).text).sha).toBe(r.sha);
  });

  test("errors come back as tool errors, and tools keep the user's permissions", async () => {
    const alice = await server.newUser("alice");
    const bob = await server.newUser("bob");
    const r = await pushedRepo(server, alice, "secret");
    expect((await callTool(alice, "get_repo", { repo: "nobody/none" })).isError).toBe(true);
    expect((await callTool(alice, "get_repo", { repo: "not-a-repo-name" })).isError).toBe(true);
    expect((await callTool(alice, "no_such_tool")).isError).toBe(true);
    expect((await callTool(bob, "read_file", { repo: r.repo.fullName, path: "README.md" })).isError).toBe(true);
    expect((await callTool(bob, "list_repos")).text).not.toContain(r.repo.fullName);
  });
});
