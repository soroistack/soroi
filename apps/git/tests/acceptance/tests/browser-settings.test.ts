import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect as vexpect, inject, test } from "vitest";
import { client, expectStatus } from "../harness/api";
import { backgroundLuminance, contrast, expect, login, useBrowser } from "../harness/browser";
import { commit, createRepo, localRepo, pushedRepo, tryGit, workDir } from "../harness/git";
import { protocolRunner, register, registrationToken, runnerWithToken } from "../harness/runner";
import { useServer } from "../harness/server";

// With --pgit-binary the server offers the CLI for download.
const server = useServer(() => ({ flags: ["--pgit-binary", inject("pgitBin")] }));
const browsing = useBrowser(server);

describe("SSH keys", () => {
  test("a key added in settings pushes over SSH until it is removed", async () => {
    const alice = await server.newUser("alice");
    const keyPath = join(workDir(server, "key"), "id_ed25519");
    execFileSync("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-C", "laptop-key", "-f", keyPath]);
    const repo = await createRepo(alice, "ssh-app");

    const page = await browsing.page(alice);
    await page.goto("/settings/keys");
    await expect(page.getByText("No SSH keys yet")).toBeVisible();
    await page.getByLabel("Public key").fill("not a key");
    await page.getByRole("button", { name: "Add key" }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await page.getByLabel(/^Name/).fill("Work laptop");
    await page.getByLabel("Public key").fill(readFileSync(keyPath + ".pub", "utf8"));
    await page.getByRole("button", { name: "Add key" }).click();
    const item = page.getByRole("main").getByRole("listitem").filter({ hasText: "Work laptop" });
    await expect(item).toBeVisible();
    await expect(item).toContainText("SHA256:");

    const { dir } = await localRepo(server);
    const push = await tryGit(dir, ["push", repo.cloneSsh, "main"], { sshKey: keyPath });
    vexpect(push.code, push.output).toBe(0);

    await item.getByRole("button", { name: "Remove" }).click();
    await expect(page.getByText("No SSH keys yet")).toBeVisible();
    await commit(dir, { "b.txt": "b\n" }, "b");
    const denied = await tryGit(dir, ["push", repo.cloneSsh, "main"], { sshKey: keyPath });
    vexpect(denied.code, denied.output).not.toBe(0);
  });
});

describe("access tokens", () => {
  test("a new token is shown once, works for the API and git, and stops working when revoked", async () => {
    const alice = await server.newUser("alice");
    const page = await browsing.page(alice);
    await page.goto("/settings/tokens");
    await page.getByPlaceholder("Token name, for example CI").fill("deploy");
    await page.getByRole("button", { name: "Create token" }).click();
    await expect(page.getByText("Copy the token now. It is not shown again.")).toBeVisible();
    const token = (await page.getByRole("main").getByText(/^pgt_/).textContent())!.trim();
    vexpect((await client(server.url, token).get("/api/v1/user")).json.username).toBe(alice.username);
    const { repo } = await pushedRepo(server, alice, "tok");
    vexpect((await tryGit(workDir(server), ["clone", "-q", repo.cloneHttp.replace("http://", `http://${alice.username}:${token}@`), "x"])).code).toBe(0);

    await page.reload();
    await expect(page.getByRole("main").getByText(/^pgt_/)).toHaveCount(0);
    const row = page.getByRole("main").getByRole("listitem").filter({ hasText: "deploy" });
    await row.getByRole("button", { name: "Revoke" }).click();
    await expect(row).toHaveCount(0);
    vexpect((await client(server.url, token).get("/api/v1/user")).status).toBe(401);
  });
});

describe("appearance", () => {
  test("the theme is saved to the account and pages stay readable in dark mode", async () => {
    const alice = await server.newUser("alice");
    const r = await pushedRepo(server, alice, "themed", { "README.md": "# Themed\n\nSome text to read.\n" });
    const page = await browsing.page(alice);
    await page.goto("/settings/appearance");
    await expect(page.getByRole("radio", { name: "Same as system" })).toBeChecked();
    vexpect(await backgroundLuminance(page)).toBeGreaterThan(0.6);
    await page.getByRole("radio", { name: "Dark" }).check();
    await expect.poll(() => backgroundLuminance(page)).toBeLessThan(0.2);

    // A new browser with a light system setting still gets dark, because the account keeps the choice.
    const fresh = await browsing.browser.newContext({ baseURL: server.url, colorScheme: "light" });
    const other = await fresh.newPage();
    await login(other, alice);
    await other.goto(`/${r.repo.fullName}`);
    vexpect(await backgroundLuminance(other)).toBeLessThan(0.2);
    vexpect(await contrast(other.getByRole("main").getByRole("heading", { name: "Themed" }))).toBeGreaterThan(7);
    vexpect(await contrast(other.getByRole("main").getByText("Some text to read."))).toBeGreaterThan(4.5);
    await other.goto("/settings/appearance");
    await expect(other.getByRole("radio", { name: "Dark" })).toBeChecked();
    await fresh.close();

    await page.getByRole("radio", { name: "Light" }).check();
    await expect.poll(() => backgroundLuminance(page)).toBeGreaterThan(0.6);
  });
});

describe("runners", () => {
  test("the runners page shows usage, edits projects and removes a runner", async () => {
    const alice = await server.newUser("alice");
    const runner = await protocolRunner(server, alice, "page-runner");
    await pushedRepo(server, alice, "ci-one", { ".plaingit-ci.yml": "a:\n  stage: build\n  script: echo\n" });
    await createRepo(alice, "ci-two");
    // The runner runs one job and says it can run two at once.
    const job = await runner.request({ concurrency: 2 });
    vexpect(job?.repo.fullName).toBe(`${alice.username}/ci-one`);

    const page = await browsing.page(alice);
    await page.goto("/settings/runners");
    const row = page.getByRole("main").getByRole("listitem").filter({ hasText: "page-runner" });
    await expect(row).toBeVisible();
    await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
    await expect(page.getByRole("main")).toContainText("Job slots in use");
    await expect(row.getByRole("link", { name: new RegExp(`${alice.username}/ci-one`) })).toBeVisible();
    await expect(row).toContainText("All your projects");

    await row.getByRole("button", { name: "Change" }).click();
    // Only an admin can pick the whole instance.
    await expect(page.getByRole("radio", { name: "Every project on this instance" })).toHaveCount(0);
    await page.getByRole("radio", { name: "Selected projects" }).check();
    await page.getByRole("checkbox", { name: `${alice.username}/ci-two` }).check();
    await page.getByRole("button", { name: "Save" }).click();
    await expect(row).toContainText(`${alice.username}/ci-two`);
    await expect(row).not.toContainText("All your projects");

    // The token is hidden until asked for, and matches the API's.
    await expect(page.getByRole("main")).toContainText(`pgit runner register --url ${server.url} --token pgrt_`);
    await page.getByRole("button", { name: "Show token" }).click();
    const token = await registrationToken(alice);
    await expect(page.getByRole("main")).toContainText(token);

    await row.getByRole("button", { name: "Remove" }).click();
    await expect(row).toHaveCount(0);
    vexpect((await client(server.url, runner.token).post("/api/v1/runner/jobs/request", {})).status).toBe(401);
  });

  test("a new registration token replaces the old one; registered runners keep working", async () => {
    const alice = await server.newUser("alice");
    const old = await registrationToken(alice);
    const reg = expectStatus(await register(server, old, "before-reset"), 201);
    const page = await browsing.page(alice);
    await page.goto("/settings/runners");
    await page.getByRole("button", { name: "Make a new token" }).click();
    await expect.poll(() => registrationToken(alice)).not.toBe(old);
    vexpect((await register(server, old, "after-reset")).status).toBe(401);
    await runnerWithToken(server, reg.id, reg.token).none(500);
  });

  test("an admin can let a runner build every project", async () => {
    await protocolRunner(server, server.admin, "admin-runner");
    const page = await browsing.page(server.admin);
    await page.goto("/settings/runners");
    const row = page.getByRole("main").getByRole("listitem").filter({ hasText: "admin-runner" });
    await row.getByRole("button", { name: "Change" }).click();
    await page.getByRole("radio", { name: "Every project on this instance" }).check();
    await page.getByRole("button", { name: "Save" }).click();
    await expect(row.getByRole("button", { name: "Change" })).toBeVisible();
    await expect(row).not.toContainText("All your projects");
  });
});

describe("MCP and CLI", () => {
  test("a token made here fills in the ready commands and works", async () => {
    const alice = await server.newUser("alice");
    const page = await browsing.page(alice);
    await page.goto("/settings/cli");
    await expect(page.getByRole("main")).toContainText("pgt_YOUR_TOKEN");
    await page.getByRole("button", { name: "Create a token for MCP and the CLI" }).click();
    const main = page.getByRole("main");
    await expect(main).not.toContainText("pgt_YOUR_TOKEN");
    const token = (await main.getByText(/^pgt_/).first().textContent())!.trim();
    await expect(main).toContainText(`claude mcp add --transport http plaingit ${server.url}/mcp --header "Authorization: Bearer ${token}"`);
    await expect(main).toContainText(`pgit login --url ${server.url} --token ${token}`);
    await expect(main).toContainText(`curl -fLo pgit ${server.url}/download/pgit`);

    const init = await client(server.url, token).post("/mcp", { jsonrpc: "2.0", id: 1, method: "initialize", params: {} });
    vexpect(init.status).toBe(200);
    const dl = await fetch(server.url + "/download/pgit");
    vexpect(dl.status).toBe(200);
    vexpect(dl.headers.get("content-disposition")).toMatch(/filename="pgit-/);
    vexpect((await dl.arrayBuffer()).byteLength).toBe(readFileSync(inject("pgitBin")).byteLength);
  });

  test("the account tab shows who you are", async () => {
    const alice = await server.newUser("alice");
    const page = await browsing.page(alice);
    await page.goto("/settings/account");
    const main = page.getByRole("main");
    await expect(main).toContainText(alice.username);
    await expect(main).toContainText(alice.email);
    await expect(main).toContainText("Member");
  });
});
