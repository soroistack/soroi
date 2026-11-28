import { afterAll, beforeAll, describe, expect as vexpect, test } from "vitest";
import { expectStatus } from "../harness/api";
import { expect, useBrowser } from "../harness/browser";
import { commit, git, localRepo, remoteOf, workDir } from "../harness/git";
import { startForge, type Forge } from "../harness/fake-forge";
import { tokenIn } from "../harness/https-fake";
import { useServer, type User } from "../harness/server";

// The link picker, a linked repo's pages, its pull requests and the collaborators on GitHub and GitLab.
let gh: Forge;
let lab: Forge;
beforeAll(async () => {
  gh = await startForge("github", server);
  gh.addUser("alice-gh", "gh-alice-token");
  gh.addUser("dev-gh", "gh-dev-token");
  gh.addUser("reader-gh", "gh-reader-token");
  gh.addUser("newbie-gh", "gh-newbie-token");
  lab = await startForge("gitlab", server);
  lab.addUser("alice-lab", "glpat-alice");
  lab.addUser("dev-lab", "glpat-dev");
});
afterAll(async () => {
  await gh?.close();
  await lab?.close();
});

const server = useServer(() => ({ flags: ["--github-api-url", gh.apiUrl] }));
const browsing = useBrowser(server);

let alice: User;
let acme: User;
let path = "";
let labPath = "";

beforeAll(async () => {
  acme = await server.newUser("acme");
  alice = await server.newUser("alice");
  path = expectStatus(await acme.api.post("/api/v1/repos", { name: "site", isPrivate: true }), 200).fullName;
  const { dir } = await localRepo(server, { "README.md": "# Site\n\nThe agency's client site.\n" });
  await git(dir, "push", "-q", remoteOf(server, acme, path), "main");
  await git(dir, "checkout", "-q", "-b", "redesign");
  await commit(dir, { "index.html": "<h1>New</h1>\n" }, "Redesign the home page");
  await git(dir, "push", "-q", remoteOf(server, acme, path), "redesign");
  gh.addRepo(acme, path, { "alice-gh": 5, "dev-gh": 3, "reader-gh": 1 });

  labPath = expectStatus(await acme.api.post("/api/v1/repos", { name: "backend", isPrivate: true }), 200).fullName;
  await git(dir, "push", "-q", remoteOf(server, acme, labPath), "main");
  lab.addRepo(acme, labPath, { "alice-lab": 50 });

  expectStatus(await alice.api.post("/api/v1/user/integrations", { provider: "github", token: "gh-alice-token" }), 200);
  const glab = expectStatus(await alice.api.post("/api/v1/user/integrations", { provider: "gitlab", baseUrl: lab.url, token: "glpat-alice" }), 200);
  expectStatus(await alice.api.post("/api/v1/repos/import", { url: `${lab.url}/${labPath}.git`, link: true, integrationId: glab.id, name: "backend" }), 200);
});

describe("linked repositories in the browser", () => {
  test("the import picker links a repository from a connected account", async () => {
    const page = await browsing.page(alice);
    await page.goto("/new");
    await page.getByRole("button", { name: "Import" }).click();
    await page.getByRole("button", { name: "GitHub alice-gh" }).click();
    await page.getByRole("button", { name: new RegExp(path) }).click();
    // Copy once stays the default, so a plain import works as before.
    await expect(page.getByRole("radio", { name: /Copy once/ })).toBeChecked();
    await expect(page.getByRole("radio", { name: /Mirror \(read only\)/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Import repository" })).toBeVisible();
    await page.getByRole("radio", { name: /Link \(code stays on GitHub\)/ }).check();
    await page.getByRole("button", { name: "Link repository" }).click();
    await page.waitForURL(`${server.url}/${alice.username}/site`);
    const note = page.getByRole("main").getByText("Linked to GitHub");
    await expect(note).toBeVisible();
    await expect(page.getByRole("link", { name: path })).toHaveAttribute("href", `${gh.url}/${path}`);
    await expect(page.getByRole("main").getByText("The agency's client site.")).toBeVisible();
  });

  test("a linked pull request: label, comment, approve and squash merge", async () => {
    // dev-gh opens the pull request on GitHub itself.
    const number = await gh.openRequest(path, "dev-gh", { title: "Redesign the home page", body: "New **look**", head: "redesign", base: "main" });

    const page = await browsing.page(alice);
    await page.goto(`/${alice.username}/site/merge_requests`);
    await expect(page.getByText(`GitHub PR #${number}`)).toBeVisible();
    await page.getByRole("link", { name: /Redesign the home page/ }).click();
    await expect(page.getByRole("heading", { name: `Redesign the home page GitHub PR #${number}` })).toBeVisible();
    await expect(page.getByRole("link", { name: "Open on GitHub" })).toHaveAttribute("href", `${gh.url}/${path}/pull/${number}`);
    await expect(page.getByRole("main").locator("strong", { hasText: "look" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Files changed 1" })).toBeVisible();

    await page.getByPlaceholder(/Leave a comment/).fill("Nice work");
    await page.getByRole("button", { name: "Comment", exact: true }).click();
    await expect(page.getByText("Nice work")).toBeVisible();
    await expect(page.getByRole("main").getByText("alice-gh", { exact: true }).first()).toBeVisible();

    await page.getByRole("button", { name: "Approve" }).click();
    await expect(page.getByText("Approved by alice-gh")).toBeVisible();

    await page.getByLabel("Squash commits into one").check();
    await page.getByRole("button", { name: "Squash and merge" }).click();
    await expect(page.getByText("Merged by alice-gh.")).toBeVisible();
    vexpect(await git(workDir(server), "ls-remote", "--heads", remoteOf(server, acme, path))).not.toContain("redesign");
  });

  test("GitHub refuses to approve your own pull request, and PlainGit says so", async () => {
    const dir = workDir(server);
    await git(dir, "clone", "-q", remoteOf(server, alice, `${alice.username}/site`), ".");
    await git(dir, "checkout", "-q", "-b", "own");
    await commit(dir, { "own.txt": "own\n" }, "Own change");
    await git(dir, "push", "-q", "origin", "own");
    const mr = expectStatus(await alice.api.post(`/api/v1/repos/${alice.username}/site/merge_requests`, { title: "Own change", sourceBranch: "own" }), 200);
    const page = await browsing.page(alice);
    await page.goto(`/${alice.username}/site/merge_requests/${mr.number}`);
    await page.getByRole("button", { name: "Approve" }).click();
    await expect(page.getByRole("alert")).toContainText("GitHub: Can not approve your own pull request");
  });

  test("collaborators on GitHub: list, invite, change and remove", async () => {
    const page = await browsing.page(alice);
    await page.goto(`/${alice.username}/site/settings`);
    const section = page.getByRole("region", { name: "Collaborators on GitHub" });
    await expect(section.getByText("reader-gh")).toBeVisible();
    await expect(section.getByRole("combobox", { name: "Role of reader-gh" })).toHaveValue("pull");
    // PlainGit's own collaborators stay a separate list.
    await expect(page.getByRole("region", { name: "Collaborators", exact: true })).toBeVisible();

    await section.getByPlaceholder("GitHub username").fill("newbie-gh");
    await section.getByRole("combobox", { name: "Role", exact: true }).selectOption("push");
    await section.getByRole("button", { name: "Add" }).click();
    await expect(section.getByText("Invited")).toBeVisible();
    vexpect(gh.invitations(path).map((i) => [i.login, i.level])).toEqual([["newbie-gh", 3]]);

    await section.getByRole("combobox", { name: "Role of reader-gh" }).selectOption("triage");
    await expect.poll(() => gh.repo(path).access.get("reader-gh")).toBe(2);

    await section.getByRole("listitem").filter({ hasText: "reader-gh" }).getByRole("button", { name: "Remove" }).click();
    await expect(section.getByText("reader-gh")).toHaveCount(0);
    vexpect(gh.repo(path).access.has("reader-gh")).toBe(false);

    await section.getByRole("listitem").filter({ hasText: "newbie-gh" }).getByRole("button", { name: "Remove" }).click();
    await expect(section.getByText("newbie-gh")).toHaveCount(0);

    await section.getByPlaceholder("GitHub username").fill("nobody-here");
    await section.getByRole("button", { name: "Add" }).click();
    await expect(section.getByRole("alert")).toContainText("GitHub has no user named nobody-here");
  });

  test("members on GitLab: add by username, change and remove", async () => {
    const page = await browsing.page(alice);
    await page.goto(`/${alice.username}/backend/settings`);
    const section = page.getByRole("region", { name: "Members on GitLab" });
    await expect(section.getByRole("combobox", { name: "Role of alice-lab" })).toHaveValue("50");
    await section.getByPlaceholder("GitLab username").fill("dev-lab");
    await section.getByRole("combobox", { name: "Role", exact: true }).selectOption("30");
    await section.getByRole("button", { name: "Add" }).click();
    await expect(section.getByRole("combobox", { name: "Role of dev-lab" })).toHaveValue("30");
    vexpect(lab.repo(labPath).access.get("dev-lab")).toBe(30);

    await section.getByRole("combobox", { name: "Role of dev-lab" }).selectOption("40");
    await expect.poll(() => lab.repo(labPath).access.get("dev-lab")).toBe(40);
    await section.getByRole("listitem").filter({ hasText: "dev-lab" }).getByRole("button", { name: "Remove" }).click();
    await expect(section.getByText("dev-lab")).toHaveCount(0);
    vexpect(lab.repo(labPath).access.has("dev-lab")).toBe(false);
    // Every call to GitLab carried alice's own GitLab token and nothing else.
    vexpect(lab.requests.filter((r) => r.authorization).every((r) => tokenIn(r.authorization) === "glpat-alice")).toBe(true);
  });
});
