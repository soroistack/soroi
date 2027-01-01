import { randomBytes, randomUUID } from "node:crypto";
import { signInAs } from "@soroi/auth/testing";
import { signRelayToken, type RelayClaims } from "@soroi/mcp";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { client, expectStatus } from "../harness/api";
import { authUrl, commit, git, localRepo, tryGit } from "../harness/git";
import { useServer } from "../harness/server";
import { suiteDatabaseReady, suiteDomain, suiteEnv as makeSuiteEnv, suiteIdentity } from "../harness/suite";

// MCP in suite mode. Agents connect to the Soroi MCP in Soroi Account, which forwards each call to
// /mcp with a short relay token signed with the suite secret. No initialize comes first.

const run = randomBytes(4).toString("hex");
const dev = `dev-${run}@suite.test`;
const outsider = `out-${run}@suite.test`;
const workspaceName = `Agents ${run}`;

const ready = await suiteDatabaseReady("suite-mcp");
const { pool, auth } = suiteIdentity();

let workspaceId = "";
let devId = "";
let outsiderId = "";

beforeAll(async () => {
  if (!ready) return;
  await auth.migrate();
  devId = (await signInAs(auth, dev)).user.id;
  outsiderId = (await signInAs(auth, outsider)).user.id;
  const { rows } = await pool.query<{ id: string }>("insert into auth.workspaces (name) values ($1) returning id", [workspaceName]);
  workspaceId = rows[0]!.id;
  await pool.query("insert into auth.members (workspace_id, user_id, role) values ($1, $2, 'owner')", [workspaceId, devId]);
});

afterAll(async () => {
  if (ready) {
    await pool.query("delete from auth.workspaces where id = $1", [workspaceId || null]);
    await pool.query("delete from auth.users where email in ($1, $2)", [dev, outsider]);
  }
  await pool.end();
});

const suiteEnv = makeSuiteEnv();
const server = useServer(() => ({ admin: false, urlHost: suiteDomain, env: suiteEnv }));

function relay(userId: string, access: "read" | "write", extra: Partial<RelayClaims> = {}, secret = suiteEnv.SOROI_AUTH_SECRET) {
  return signRelayToken(secret, {
    app: "git",
    userId,
    workspaceId,
    access,
    connectionId: randomUUID(),
    clientName: "Claude Code",
    ...extra,
  });
}

let nextId = 1;

function rpc(token: string | undefined, method: string, params?: unknown) {
  return client(server.url, token).post("/mcp", { jsonrpc: "2.0", id: nextId++, method, params });
}

async function toolNames(token: string) {
  const tools = expectStatus(await rpc(token, "tools/list"), 200).result.tools as { name: string }[];
  return tools.map((t) => t.name).sort();
}

async function callTool(token: string, name: string, args: Record<string, unknown> = {}) {
  const res = expectStatus(await rpc(token, "tools/call", { name, arguments: args }), 200);
  const result = res.result;
  expect(result.content[0].type).toBe("text");
  return { text: result.content[0].text as string, isError: result.isError === true };
}

const readTools = ["whoami", "list_repos", "get_repo", "read_file", "list_merge_requests", "get_merge_request", "list_pipelines", "get_pipeline", "get_job_log", "list_workspaces"];
const writeTools = ["create_merge_request", "comment_on_merge_request", "merge_merge_request", "run_pipeline", "retry_pipeline", "cancel_pipeline"];

describe.skipIf(!ready)("MCP through the Soroi relay", () => {
  let username = "";
  let token = "";
  let fullName = "";
  let dir = "";

  test("tools/list and tools/call answer without initialize, as the Soroi person", async () => {
    const write = relay(devId, "write");
    expect(await toolNames(write)).toEqual([...readTools, ...writeTools].sort());
    const me = await callTool(write, "whoami");
    expect(me.isError, me.text).toBe(false);
    username = JSON.parse(me.text).username;
    expect(username).toBe(`dev-${run}`);
    expect((await callTool(write, "list_workspaces")).text).toContain(workspaceName);
  });

  test("an agent with write access reads code and merges a merge request", async () => {
    // The CLI token only sets up the repo: git and API v1 take pgt_ tokens, MCP does not.
    token = await server.cli("token", "create", "--username", username, "--name", "setup");
    const repo = expectStatus(await client(server.url, token).post("/api/v1/repos", { name: "app", isPrivate: true }), 200);
    fullName = repo.fullName;
    ({ dir } = await localRepo(server, { "README.md": "# app\n", "src/main.go": "package main\n" }));
    const remote = authUrl(server, username, token, fullName);
    await git(dir, "push", "-q", remote, "main");
    await git(dir, "checkout", "-q", "-b", "feature");
    await commit(dir, { "src/main.go": "package main\n\nfunc main() {}\n" }, "add main");
    await git(dir, "push", "-q", remote, "feature");

    const write = relay(devId, "write");
    expect((await callTool(write, "list_repos")).text).toContain(fullName);
    expect((await callTool(write, "read_file", { repo: fullName, path: "src/main.go" })).text).toBe("package main\n");
    expect((await callTool(write, "read_file", { repo: fullName, path: "src/main.go", ref: "feature" })).text).toContain("func main()");

    const created = await callTool(write, "create_merge_request", { repo: fullName, title: "Add main", source_branch: "feature" });
    expect(created.isError, created.text).toBe(false);
    expect((await callTool(write, "comment_on_merge_request", { repo: fullName, number: 1, body: "From an agent" })).isError).toBe(false);
    expect((await callTool(write, "get_merge_request", { repo: fullName, number: 1 })).text).toContain("From an agent");
    const merged = await callTool(write, "merge_merge_request", { repo: fullName, number: 1, squash: true });
    expect(merged.isError, merged.text).toBe(false);
    expect(expectStatus(await client(server.url, token).get(`/api/v1/repos/${fullName}/merge_requests/1`), 200).state).toBe("merged");
  });

  test("read access lists only reading tools and refuses the others", async () => {
    const read = relay(devId, "read");
    expect(await toolNames(read)).toEqual([...readTools].sort());
    expect((await callTool(read, "read_file", { repo: fullName, path: "README.md" })).text).toBe("# app\n");
    const refused = await callTool(read, "create_merge_request", { repo: fullName, title: "Sneaky", source_branch: "feature" });
    expect(refused.isError).toBe(true);
    expect(refused.text).toMatch(/only read/i);
    expect((await callTool(read, "list_merge_requests", { repo: fullName, state: "all" })).text).not.toContain("Sneaky");
  });

  test("tools keep the person's permissions, and errors come back as tool errors", async () => {
    const write = relay(devId, "write");
    expect((await callTool(write, "get_repo", { repo: "nobody/none" })).isError).toBe(true);
    expect((await callTool(write, "get_repo", { repo: "not-a-repo-name" })).isError).toBe(true);
    expect((await callTool(write, "no_such_tool")).isError).toBe(true);
    const stranger = relay(outsiderId, "write");
    expect((await callTool(stranger, "read_file", { repo: fullName, path: "README.md" })).isError).toBe(true);
    expect((await callTool(stranger, "list_repos")).text).not.toContain(fullName);
  });

  test("an agent stays in the workspace of its connection", async () => {
    const { rows } = await pool.query<{ id: string }>("insert into auth.workspaces (name) values ($1) returning id", [`Other ${run}`]);
    const otherId = rows[0]!.id;
    await pool.query("insert into auth.members (workspace_id, user_id, role) values ($1, $2, 'owner')", [otherId, devId]);
    const other = relay(devId, "write", { workspaceId: otherId });
    expect((await callTool(other, "list_repos")).text).not.toContain(fullName);
    expect((await callTool(other, "list_workspaces")).text).not.toContain(workspaceName);
    expect((await callTool(other, "read_file", { repo: fullName, path: "README.md" })).isError).toBe(true);
    await pool.query("delete from auth.workspaces where id = $1", [otherId]);
  });

  test("/mcp takes only a relay token for Git, and the relay token works nowhere else", async () => {
    expect((await rpc(undefined, "tools/list")).status).toBe(401);
    expect((await rpc(token, "tools/list")).status).toBe(401);
    expect((await rpc(relay(devId, "write", { app: "design" }), "tools/list")).status).toBe(401);
    expect((await rpc(relay(devId, "write", {}, randomBytes(32).toString("base64url")), "tools/list")).status).toBe(401);
    expect((await client(server.url, relay(devId, "write")).get("/mcp")).status).toBe(405);

    const write = relay(devId, "write");
    expect((await client(server.url, write).get("/api/v1/user")).status).toBe(401);
    const pushed = await tryGit(dir, ["push", authUrl(server, username, write, fullName), "feature:other"]);
    expect(pushed.code).not.toBe(0);
  });
});
