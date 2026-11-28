import { beforeAll, describe, test } from "vitest";
import { expectStatus } from "../harness/api";
import { expect, useBrowser } from "../harness/browser";
import { commit, git, pushedRepo } from "../harness/git";
import { useServer, type User } from "../harness/server";

const server = useServer();
const browsing = useBrowser(server);

let alice: User;
let full = "";

// main and feature/x split after "first": feature/x adds b.txt, main adds c.txt.
beforeAll(async () => {
  alice = await server.newUser("alice");
  const r = await pushedRepo(server, alice, "app", { "a.txt": "a\n" });
  full = r.repo.fullName;
  await git(r.dir, "checkout", "-q", "-b", "feature/x");
  await commit(r.dir, { "b.txt": "b\n" }, "add b");
  await git(r.dir, "checkout", "-q", "main");
  await commit(r.dir, { "c.txt": "c\n" }, "add c on main");
  await git(r.dir, "push", "-q", r.remote, "main", "feature/x");
});

describe("compare", () => {
  test("three dots show what head added since the split, two dots the direct difference", async () => {
    const page = await browsing.page(alice);
    await page.goto(`/${full}/branches`);
    await page.getByRole("main").getByRole("listitem").filter({ hasText: "feature/x" }).getByRole("link", { name: "Compare" }).click();
    await page.waitForURL(/\/compare\/main\.\.\.feature\/x$/);
    const main = page.getByRole("main");
    await expect(main).toContainText("1 file changed");
    await expect(main).toContainText("1 commit");
    await expect(main.getByRole("link", { name: /add b/ })).toBeVisible();
    await expect(main.getByText("b.txt", { exact: true })).toBeVisible();
    await expect(main.getByText("c.txt", { exact: true })).toHaveCount(0);

    await page.getByRole("combobox", { name: "Show" }).selectOption({ label: "Direct difference" });
    await page.getByRole("button", { name: "Compare", exact: true }).click();
    await page.waitForURL(/\/compare\/main\.\.feature\/x$/);
    await expect(main).toContainText("2 files changed");
    await expect(main.getByText("c.txt", { exact: true })).toBeVisible();
  });

  test("an unknown ref shows an error", async () => {
    const page = await browsing.page(alice);
    await page.goto(`/${full}/compare/main...nope`);
    await expect(page.getByRole("main")).not.toContainText("file changed");
    await expect(page.getByRole("main").getByText("No branch, tag or commit named nope")).toBeVisible();
  });

  test("compare offers a merge request, then links the open one", async () => {
    const page = await browsing.page(alice);
    await page.goto(`/${full}/compare/main...feature/x`);
    await page.getByRole("link", { name: "Open merge request" }).click();
    await page.waitForURL(/\/merge_requests\/new/);
    await page.getByLabel("Title").fill("Add b");
    await page.getByRole("button", { name: "Create merge request" }).click();
    await page.waitForURL(/\/merge_requests\/1$/);
    expectStatus(await alice.api.get(`/api/v1/repos/${full}/merge_requests/1`), 200);

    await page.goto(`/${full}/compare/main...feature/x`);
    await page.getByRole("link", { name: "View merge request !1" }).click();
    await page.waitForURL(/\/merge_requests\/1$/);
  });
});

describe("commit graph", () => {
  test("shows every branch with its commits, and filters by branch", async () => {
    const page = await browsing.page(alice);
    await page.goto(`/${full}/commits/main`);
    await page.getByRole("link", { name: "Graph", exact: true }).click();
    await page.waitForURL(/\/graph/);
    const items = page.getByRole("main").getByRole("listitem");
    await expect(items).toHaveCount(3);
    await expect(items.filter({ hasText: "add b" })).toContainText("feature/x");
    await expect(items.filter({ hasText: "add c on main" })).toContainText("main");

    await page.getByRole("combobox", { name: "Branch" }).selectOption("feature/x");
    await expect(items).toHaveCount(2);
    await expect(items.filter({ hasText: "add c on main" })).toHaveCount(0);
    await page.getByRole("link", { name: "List", exact: true }).click();
    await page.waitForURL(/\/commits\//);
  });
});
