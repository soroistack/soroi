import { createServer, type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect as vexpect, test } from "vitest";
import { expectStatus } from "../harness/api";
import { expect, useBrowser } from "../harness/browser";
import { pushedRepo } from "../harness/git";
import { startHttpsFake, tokenIn, type HttpsFake } from "../harness/https-fake";
import { useServer, type User } from "../harness/server";

// fakeGitHub answers like api.github.com for the token "gh-good".
let github: HttpServer;
let githubUrl = "";
const githubSeen: string[] = [];
// gitlab is an https GitLab: its API, plus git over HTTP for its repos, which need the token "glpat-good".
let gitlab: HttpsFake;
// evil is another host. A connected account's token must never reach it.
let evil: HttpsFake;
let sourceRepo = "";

beforeAll(async () => {
  github = createServer((req, res) => {
    githubSeen.push(String(req.headers.authorization ?? ""));
    res.setHeader("Content-Type", "application/json");
    if (req.headers.authorization !== "Bearer gh-good") {
      res.statusCode = 401;
      return res.end("{}");
    }
    if (req.url === "/user") return res.end(JSON.stringify({ login: "octo" }));
    if (req.url?.startsWith("/user/repos")) {
      return res.end(JSON.stringify([
        { full_name: "acme/api", clone_url: "https://github.com/acme/api.git", private: true, default_branch: "main", description: "The API" },
        { full_name: "acme/web", clone_url: "https://github.com/acme/web.git", private: false, default_branch: "main", description: "The site" },
      ]));
    }
    res.statusCode = 404;
    res.end("{}");
  });
  await new Promise<void>((r) => github.listen(0, "127.0.0.1", r));
  githubUrl = `http://127.0.0.1:${(github.address() as AddressInfo).port}`;

  evil = await startHttpsFake();
  gitlab = await startHttpsFake({
    handle: (req, res) => {
      const url = new URL(req.url ?? "/", "https://gitlab.test");
      const json = (status: number, body: unknown) => {
        res.writeHead(status, { "Content-Type": "application/json" });
        res.end(JSON.stringify(body));
        return true;
      };
      if (url.pathname.startsWith("/api/v4/")) {
        if (req.headers.authorization !== "Bearer glpat-good") return json(401, { message: "401 Unauthorized" });
        if (url.pathname === "/api/v4/user") return json(200, { username: "lab" });
        if (url.pathname === "/api/v4/projects") {
          const all = [
            { path_with_namespace: "group/svc", http_url_to_repo: `${gitlab.url}/${sourceRepo}.git`, visibility: "private", description: "Service" },
            { path_with_namespace: "group/elsewhere", http_url_to_repo: `${evil.url}/group/elsewhere.git`, visibility: "private", description: "" },
          ];
          const q = url.searchParams.get("search") ?? "";
          return json(200, all.filter((p) => p.path_with_namespace.includes(q)));
        }
        return json(404, {});
      }
      // Git requests need the GitLab token. The repo behind it is public on PlainGit, so the header goes.
      if (tokenIn(String(req.headers.authorization ?? "")) !== "glpat-good") {
        res.writeHead(401, { "WWW-Authenticate": 'Basic realm="GitLab"' });
        res.end();
        return true;
      }
      delete req.headers.authorization;
      return false;
    },
    proxyTo: () => server.url,
  });
});

afterAll(async () => {
  await gitlab?.close();
  await evil?.close();
  await new Promise((r) => github?.close(r));
});

const server = useServer(() => ({ flags: ["--github-api-url", githubUrl] }));
const browsing = useBrowser(server);

let alice: User;
beforeAll(async () => {
  alice = await server.newUser("alice");
  const owner = await server.newUser("upstream");
  const src = await pushedRepo(server, owner, "svc-src", { "README.md": "# Service\n" }, { isPrivate: false });
  sourceRepo = src.repo.fullName;
});

describe("integrations", () => {
  test("connect GitHub: a bad token is refused, a good one shows the account", async () => {
    const page = await browsing.page(alice);
    await page.goto("/settings/integrations");
    // The GitHub card comes first, so its token field is the first one.
    await page.getByLabel(/^Access token/).first().fill("gh-bad");
    await page.getByRole("button", { name: "Connect GitHub" }).click();
    await expect(page.getByRole("alert")).toContainText("did not accept the token");

    await page.getByLabel(/^Access token/).first().fill("gh-good");
    await page.getByRole("button", { name: "Connect GitHub" }).click();
    await expect(page.getByText("Connected")).toBeVisible();
    await expect(page.getByText("octo", { exact: true })).toBeVisible();
    vexpect(githubSeen).toContain("Bearer gh-good");
    await page.reload();
    vexpect(await page.content()).not.toContain("gh-good");
  });

  test("connect GitLab on your own server; it must be https", async () => {
    const page = await browsing.page(alice);
    await page.goto("/settings/integrations");
    await page.getByLabel(/^Server/).fill("ftp://gitlab.example.test");
    await page.getByLabel(/^Access token/).last().fill("glpat-good");
    await page.getByRole("button", { name: "Connect GitLab" }).click();
    await expect(page.getByRole("alert")).toContainText("https");

    await page.getByLabel(/^Server/).fill(gitlab.url);
    await page.getByLabel(/^Access token/).last().fill("glpat-good");
    await page.getByRole("button", { name: "Connect GitLab" }).click();
    await expect(page.getByText("lab", { exact: true })).toBeVisible();
    vexpect(await page.content()).not.toContain("glpat-good");
  });

  test("the import page lists and filters the connected accounts' repositories", async () => {
    const page = await browsing.page(alice);
    await page.goto("/new");
    await page.getByRole("button", { name: "Import" }).click();
    await expect(page.getByRole("button", { name: "GitHub octo" })).toBeVisible();
    await expect(page.getByRole("button", { name: "GitLab lab" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Other URL" })).toBeVisible();

    await page.getByRole("button", { name: "GitHub octo" }).click();
    await expect(page.getByRole("button", { name: /acme\/api/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /acme\/web/ })).toBeVisible();
    await page.getByPlaceholder("Search repositories").fill("WEB");
    await expect(page.getByRole("button", { name: /acme\/api/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /acme\/web/ })).toBeVisible();
  });

  test("import through GitLab sends the token to GitLab and copies the repository", async () => {
    const page = await browsing.page(alice);
    await page.goto("/new");
    await page.getByRole("button", { name: "Import" }).click();
    await page.getByRole("button", { name: "GitLab lab" }).click();
    await page.getByRole("button", { name: /group\/svc/ }).click();
    await page.getByLabel("Name", { exact: true }).fill("svc");
    const before = gitlab.requests.length;
    await page.getByRole("button", { name: "Import repository" }).click();
    await page.waitForURL(`${server.url}/${alice.username}/svc`);
    await expect(page.getByRole("main").getByRole("heading", { name: "Service" })).toBeVisible();
    vexpect(gitlab.requests.slice(before).some((r) => !r.path.startsWith("/api/") && tokenIn(r.authorization) === "glpat-good")).toBe(true);
    expectStatus(await alice.api.get(`/api/v1/repos/${alice.username}/svc`), 200);
  });

  test("a repository on another host is refused, and that host never sees the token", async () => {
    const page = await browsing.page(alice);
    await page.goto("/new");
    await page.getByRole("button", { name: "Import" }).click();
    await page.getByRole("button", { name: "GitLab lab" }).click();
    await page.getByRole("button", { name: /group\/elsewhere/ }).click();
    await page.getByLabel("Name", { exact: true }).fill("elsewhere");
    await page.getByRole("button", { name: "Import repository" }).click();
    await expect(page.getByRole("alert")).toHaveText("That repository is not on the connected account's server");
    vexpect(evil.requests).toEqual([]);
    vexpect((await alice.api.get(`/api/v1/repos/${alice.username}/elsewhere`)).status).toBe(404);

    // Another user cannot borrow alice's accounts: they look missing, whatever the ID.
    const bob = await server.newUser("bob");
    for (const id of [1, 2, 3]) {
      const res = await bob.api.post("/api/v1/repos/import", { url: `${gitlab.url}/${sourceRepo}.git`, integrationId: id, name: `borrowed-${id}` });
      vexpect(res.status).toBe(404);
    }
  });

  test("disconnect removes the account", async () => {
    const page = await browsing.page(alice);
    await page.goto("/settings/integrations");
    await expect(page.getByText("octo", { exact: true })).toBeVisible();
    // GitHub's card comes before GitLab's.
    await page.getByRole("button", { name: "Disconnect" }).first().click();
    await expect(page.getByText("octo", { exact: true })).toHaveCount(0);
    await expect(page.getByText("lab", { exact: true })).toBeVisible();
    await page.goto("/new");
    await page.getByRole("button", { name: "Import" }).click();
    await expect(page.getByRole("button", { name: "GitHub octo" })).toHaveCount(0);
  });

  // GitHub's clone URLs are on github.com, and the token may only go to that host. A fake cannot stand in
  // without a flag for GitHub's git host, so importing through GitHub would need the real GitHub.
  test.skip("import through GitHub copies the picked repository", () => {});
});
