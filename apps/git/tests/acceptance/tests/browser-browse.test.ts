import { beforeAll, describe, expect as vexpect, test } from "vitest";
import { expectStatus } from "../harness/api";
import { expect, useBrowser } from "../harness/browser";
import { commit, git, pushedRepo } from "../harness/git";
import { useServer, type User } from "../harness/server";

const server = useServer();
const browsing = useBrowser(server);

let alice: User;
let full = "";
let firstSha = "";
let secondSha = "";
let renameSha = "";

beforeAll(async () => {
  alice = await server.newUser("alice");
  const r = await pushedRepo(server, alice, "app", {
    "README.md": "# App\n\nHello **world**. See [the guide](docs/guide.md).\n\n<script>window.readmeRan = 1</script>\n",
    "src/main.ts": "export function main() {\n  return 42;\n}\n",
    "docs/guide.md": "# Guide\n",
  }, { isPrivate: false });
  full = r.repo.fullName;
  firstSha = r.sha;
  await commit(r.dir, { "src/main.ts": "export function main() {\n  return 42;\n}\n\nexport const answer = 43;\n" }, "add the answer");
  secondSha = await git(r.dir, "rev-parse", "HEAD");
  await git(r.dir, "tag", "v1.0");
  await git(r.dir, "checkout", "-q", "-b", "feature/docs");
  await commit(r.dir, { "docs/more.md": "# More\n" }, "more docs");
  await git(r.dir, "mv", "docs/guide.md", "docs/handbook.md");
  await git(r.dir, "commit", "-q", "-m", "rename the guide");
  renameSha = await git(r.dir, "rev-parse", "HEAD");
  await git(r.dir, "push", "-q", r.remote, "main", "feature/docs", "v1.0");
});

describe("create a repository", () => {
  test("the form makes a repository and the empty page shows how to push", async () => {
    const page = await browsing.page(alice);
    await page.goto("/new");
    await page.getByLabel("Name", { exact: true }).fill("has space");
    await page.getByRole("button", { name: "Create repository" }).click();
    await expect(page.getByRole("alert")).toBeVisible();

    await page.getByLabel("Name", { exact: true }).fill("web-app");
    await page.getByLabel("Description").fill("The web app");
    await page.getByRole("radio", { name: /^Public/ }).check();
    await page.getByRole("button", { name: "Create repository" }).click();
    await page.waitForURL(`${server.url}/${alice.username}/web-app`);
    await expect(page.getByRole("heading", { name: "This repository is empty" })).toBeVisible();
    await expect(page.getByRole("main")).toContainText(`git remote add origin`);
    await expect(page.getByRole("main")).toContainText(`${alice.username}/web-app.git`);

    const repo = expectStatus(await alice.api.get(`/api/v1/repos/${alice.username}/web-app`), 200);
    vexpect(repo).toMatchObject({ description: "The web app", isPrivate: false });
  });
});

describe("browse", () => {
  test("the repository page lists files and renders the README", async () => {
    const page = await browsing.page(alice);
    await page.goto(`/${full}`);
    const main = page.getByRole("main");
    await expect(main.getByRole("link", { name: "src", exact: true })).toBeVisible();
    await expect(main.getByRole("link", { name: /^README\.md/ })).toBeVisible();
    await expect(main.getByRole("heading", { name: "App", exact: true })).toBeVisible();
    await expect(main.locator("strong", { hasText: "world" })).toBeVisible();
    await expect(main.getByRole("link", { name: "add the answer" }).first()).toBeVisible();
    // Folders come before files, and README scripts never run.
    const entries = main.getByRole("list").first().getByRole("listitem");
    await expect(entries.nth(0)).toHaveText(/^docs/);
    await expect(entries.nth(1)).toHaveText(/^src/);
    vexpect(await page.evaluate(() => (window as any).readmeRan)).toBeUndefined();
  });

  test("folders, files, raw, blame and file history", async () => {
    const page = await browsing.page(alice);
    await page.goto(`/${full}`);
    await page.getByRole("main").getByRole("link", { name: "src", exact: true }).click();
    await page.waitForURL(`${server.url}/${full}/tree/main/src`);
    await page.getByRole("main").getByRole("link", { name: /^main\.ts/ }).click();
    await page.waitForURL(`${server.url}/${full}/blob/main/src/main.ts`);
    await expect(page.getByRole("row", { name: /return 42;/ })).toBeVisible();
    await expect(page.getByRole("row", { name: /export const answer = 43;/ })).toBeVisible();

    const rawHref = await page.getByRole("link", { name: "Raw" }).getAttribute("href");
    const raw = await fetch(server.url + rawHref);
    vexpect(await raw.text()).toBe("export function main() {\n  return 42;\n}\n\nexport const answer = 43;\n");
    vexpect(raw.headers.get("content-security-policy")).toContain("sandbox");

    await page.getByRole("link", { name: "Blame" }).click();
    await page.waitForURL(`${server.url}/${full}/blame/main/src/main.ts`);
    // Each blame chunk starts with the commit that last changed its lines.
    await expect(page.getByRole("row", { name: /^first .*export function main/ })).toBeVisible();
    await expect(page.getByRole("row", { name: /^add the answer / })).toBeVisible();
    await expect(page.getByRole("row", { name: /answer = 43/ })).toBeVisible();

    await page.goto(`/${full}/blob/main/src/main.ts`);
    await page.getByRole("link", { name: "History" }).first().click();
    await page.waitForURL(`${server.url}/${full}/commits/main/src/main.ts`);
    const items = page.getByRole("main").getByRole("listitem");
    await expect(items).toHaveCount(2);
    await expect(items.first()).toContainText("add the answer");
  });

  test("a file at a tag and a commit, and a missing file is a 404 page", async () => {
    const page = await browsing.page(alice);
    await page.goto(`/${full}/blob/${firstSha}/src/main.ts`);
    await expect(page.getByRole("row", { name: /return 42;/ })).toBeVisible();
    await expect(page.getByRole("row", { name: /answer = 43/ })).toHaveCount(0);
    await page.goto(`/${full}/blob/v1.0/src/main.ts`);
    await expect(page.getByRole("row", { name: /answer = 43/ })).toBeVisible();
    const missing = await page.goto(`/${full}/blob/main/nope.txt`);
    vexpect(missing?.status()).toBe(404);
  });

  test("commits and a commit's diff", async () => {
    const page = await browsing.page(alice);
    await page.goto(`/${full}/commits/main`);
    const items = page.getByRole("main").getByRole("listitem");
    await expect(items).toHaveCount(2);
    await expect(items.nth(0)).toContainText("add the answer");
    await expect(items.nth(1)).toContainText("first");
    await items.nth(0).getByRole("link").first().click();
    await page.waitForURL(`${server.url}/${full}/commit/${secondSha}`);
    await expect(page.getByRole("heading", { name: "add the answer" })).toBeVisible();
    await expect(page.getByRole("main")).toContainText("src/main.ts");
    await expect(page.getByRole("row", { name: /\+ export const answer = 43;/ })).toBeVisible();
  });

  test("branches and tags", async () => {
    const page = await browsing.page(alice);
    await page.goto(`/${full}/branches`);
    const main = page.getByRole("main");
    await expect(main.getByRole("link", { name: /^main Default/ })).toBeVisible();
    await main.getByRole("link", { name: /^feature\/docs/ }).click();
    await page.waitForURL(/\/tree\/feature\/docs$/);
    await page.getByRole("main").getByRole("link", { name: "docs", exact: true }).click();
    await expect(page.getByRole("main").getByRole("link", { name: /^more\.md/ })).toBeVisible();

    // A branch name with a slash still finds the file after it.
    await page.goto(`/${full}/blob/feature/docs/docs/more.md`);
    await expect(page.getByRole("main").getByRole("heading", { name: "More", exact: true })).toBeVisible();
    await page.goto(`/${full}/commit/${renameSha}`);
    await expect(page.getByRole("main")).toContainText("Renamed");
    await expect(page.getByRole("main")).toContainText("docs/handbook.md");

    await page.goto(`/${full}/tags`);
    await expect(page.getByRole("main").getByRole("link", { name: /^v1\.0/ })).toBeVisible();
  });

  test("a public repository is readable without login, a private one is a 404", async () => {
    const page = await browsing.page();
    await page.goto(`/${full}`);
    await expect(page.getByRole("main").getByRole("heading", { name: "App", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Settings", exact: true })).toHaveCount(0);

    await pushedRepo(server, alice, "hidden");
    const res = await page.goto(`/${alice.username}/hidden`);
    vexpect(res?.status()).toBe(404);
    await expect(page.getByRole("main")).not.toContainText("README");
  });
});
