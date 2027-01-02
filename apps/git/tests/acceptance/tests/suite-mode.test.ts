import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { signInAs } from "@soroi/auth/testing";
import { afterAll, beforeAll, describe, expect, inject, test } from "vitest";
import { client, expectStatus } from "../harness/api";
import { useBrowser, expect as pwExpect } from "../harness/browser";
import { authUrl, git, localRepo, tryGit } from "../harness/git";
import { useServer } from "../harness/server";
import { suiteDatabaseReady, suiteDomain, suiteEnv as makeSuiteEnv, suiteIdentity } from "../harness/suite";

// Suite mode: the hosted Soroi Git, where Soroi Account signs people in and Soroi workspaces own
// the repositories. harness/suite.ts sets up the identity database.

const run = randomBytes(4).toString("hex");
const owner = `owner-${run}@suite.test`;
const dev = `dev-${run}@suite.test`;
const workspaceName = `Suite ${run}`;
const domain = suiteDomain;
const accountOrigin = `http://account.${domain}:3075`;

const ready = await suiteDatabaseReady("suite-mode");
const { pool, auth } = suiteIdentity();

let workspaceId = "";
let devCookie = "";

beforeAll(async () => {
  if (!ready) return;
  await auth.migrate();
  const { user: ownerUser } = await signInAs(auth, owner, { name: "Owner" });
  const signedIn = await signInAs(auth, dev);
  devCookie = signedIn.cookie;
  const { rows } = await pool.query<{ id: string }>("insert into auth.workspaces (name) values ($1) returning id", [workspaceName]);
  workspaceId = rows[0]!.id;
  await pool.query("insert into auth.members (workspace_id, user_id, role) values ($1, $2, 'owner'), ($1, $3, 'member')", [
    workspaceId,
    ownerUser.id,
    signedIn.user.id,
  ]);
});

afterAll(async () => {
  if (ready) {
    await pool.query("delete from auth.workspaces where id = $1", [workspaceId || null]);
    await pool.query("delete from auth.users where email in ($1, $2)", [owner, dev]);
  }
  await pool.end();
});

const suiteEnv = makeSuiteEnv();
const server = useServer(() => ({ admin: false, urlHost: domain, env: suiteEnv }));
const browsing = useBrowser(server);

const asDev = () => client(server.url, undefined);
const withCookie = () => ({ headers: { cookie: devCookie } });

describe.skipIf(!ready)("suite mode", () => {
  let username = "";
  let token = "";
  let slug = "";
  let fullName = "";

  test("a visitor sees the landing page without self-hosting", async () => {
    const res = await server.anon.get("/");
    expect(res.status).toBe(200);
    const html = res.text;
    expect(html).toContain("Git hosting with nothing extra");
    expect(html).toContain(`${accountOrigin}/login?next=`);
    expect(html).not.toContain("Host it yourself");
    expect(html).not.toContain("self-host");
  });

  test("a visitor of any other page goes to the Soroi Account login and comes back to it", async () => {
    const res = await server.anon.get("/new");
    expect(res.status).toBeGreaterThanOrEqual(300);
    expect(res.status).toBeLessThan(400);
    const location = new URL(res.headers.get("location") ?? "");
    expect(location.origin).toBe(accountOrigin);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("next")).toBe(`${server.url}/new`);

    const login = await server.anon.get("/login");
    expect(new URL(login.headers.get("location") ?? "").pathname).toBe("/login");
    expect(new URL(login.headers.get("location") ?? "").origin).toBe(accountOrigin);
  });

  test("the soroi cookie signs in, and the Soroi workspace is the only workspace", async () => {
    const me = expectStatus(await asDev().get("/api/v1/user", withCookie()), 200);
    username = me.username;
    expect(username).toBe(`dev-${run}`);

    const workspaces = expectStatus(await asDev().get("/api/v1/workspaces", withCookie()), 200);
    expect(workspaces).toHaveLength(1);
    expect(workspaces[0]).toMatchObject({ name: workspaceName, role: "member" });
    expect(workspaces[0].personal).toBeFalsy();
    slug = workspaces[0].slug;
    expect(slug).toBe(`suite-${run}`);

    const page = await browsing.browser.newContext({ baseURL: server.url });
    const [cookieName = "", cookieValue = ""] = devCookie.split(/=(.*)/);
    await page.addCookies([{ name: cookieName, value: cookieValue, url: server.url }]);
    const tab = await page.newPage();
    await tab.goto("/");
    await pwExpect(tab.getByRole("button", { name: /switch workspace/i })).toContainText(workspaceName);
    await tab.goto(`/${slug}?tab=members`);
    await pwExpect(tab.getByRole("link", { name: /manage in soroi account/i })).toHaveAttribute(
      "href",
      `${accountOrigin}/people`,
    );
    await pwExpect(tab.getByText(`owner-${run}`)).toBeVisible();
    await tab.goto("/settings/cli");
    await pwExpect(tab.getByRole("link", { name: "AI agents" })).toHaveAttribute("href", `${accountOrigin}/agents`);
    await page.close();
  });

  test("workspaces and accounts are made in Soroi Account, not here", async () => {
    const made = await asDev().post("/api/v1/workspaces", { slug: "mine", name: "Mine" }, withCookie());
    expect(made.status).toBe(403);
    const args = ["user", "create", "--username", "x", "--email", "x@suite.test", "--password", "a-long-password", "--data", server.dataDir];
    if (server.databaseUrl) args.push("--database-url", server.databaseUrl);
    const created = await new Promise<{ code: number; output: string }>((resolve) =>
      execFile(inject("plaingitBin"), args, { env: { ...process.env, ...suiteEnv } }, (err, stdout, stderr) =>
        resolve({ code: err ? 1 : 0, output: stdout + stderr }),
      ),
    );
    expect(created.code).toBe(1);
    expect(created.output).toMatch(/soroi account/i);
  });

  test("a session from before the last 15 minutes cannot make lasting access", async () => {
    const addKey = () => asDev().post("/api/v1/user/keys", { name: "laptop", publicKey: "not a key" }, withCookie());
    expect((await addKey()).status).toBe(400);
    expectStatus(await asDev().get("/api/v1/runners/registration_token", withCookie()), 200);
    const age = (interval: string) =>
      pool.query("update auth.sessions set reauth_at = now() - $1::interval where user_id = (select id from auth.users where email = $2)", [interval, dev]);
    await age("16 minutes");
    expect((await addKey()).status).toBe(403);
    expect((await asDev().get("/api/v1/runners/registration_token", withCookie())).status).toBe(403);

    const page = await browsing.browser.newContext({ baseURL: server.url });
    const [cookieName = "", cookieValue = ""] = devCookie.split(/=(.*)/);
    await page.addCookies([{ name: cookieName, value: cookieValue, url: server.url }]);
    const tab = await page.newPage();
    for (const path of ["/settings/tokens", "/settings/keys", "/settings/runners", "/settings/cli"]) {
      await tab.goto(path);
      await pwExpect(tab.getByRole("link", { name: "Confirm", exact: true })).toHaveAttribute(
        "href",
        `${accountOrigin}/reauth?next=${encodeURIComponent(server.url + path)}`,
      );
    }
    await age("0 minutes");
    await tab.goto("/settings/tokens");
    await pwExpect(tab.getByRole("button", { name: "Create token" })).toBeVisible();
    await page.close();
  });

  test("a token pushes into a workspace repo", async () => {
    token = await server.cli("token", "create", "--username", username, "--name", "suite");
    expect(token).toMatch(/^pgt_/);
    const api = client(server.url, token);
    // Without a namespace the repo goes to the first workspace: there is no personal one.
    const repo = expectStatus(await api.post("/api/v1/repos", { name: "app", isPrivate: true }), 200);
    fullName = repo.fullName;
    expect(fullName).toBe(`${slug}/app`);

    const { dir } = await localRepo(server);
    await git(dir, "push", "-q", authUrl(server, username, token, fullName), "main");
    expectStatus(await api.get(`/api/v1/repos/${fullName}/contents/README.md?ref=main`), 200);
  });

  test("a password is refused over HTTPS with a clear message", async () => {
    // Each test pushes from its own work tree. An empty folder would run git in this checkout.
    const { dir } = await localRepo(server);
    const res = await tryGit(dir, ["push", authUrl(server, username, "soroi-demo-2026", fullName), "main"]);
    expect(res.code).not.toBe(0);
    expect(res.output).toMatch(/access token/i);
  });

  test("a person who leaves the workspace can no longer push", async () => {
    await pool.query("delete from auth.members where workspace_id = $1 and user_id = (select id from auth.users where email = $2)", [
      workspaceId,
      dev,
    ]);
    const { dir } = await localRepo(server);
    const res = await tryGit(dir, ["push", authUrl(server, username, token, fullName), "main"]);
    expect(res.code).not.toBe(0);
    expect(res.output).toMatch(/repository not found/i);
  });
});
