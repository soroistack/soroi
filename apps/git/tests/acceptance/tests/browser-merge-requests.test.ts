import { beforeAll, describe, expect as vexpect, test } from "vitest";
import { expectStatus } from "../harness/api";
import { expect, useBrowser, type Page } from "../harness/browser";
import { commit, git, pushedRepo } from "../harness/git";
import { useServer, type User } from "../harness/server";
import { waitFor } from "../harness/wait";

const server = useServer();
const browsing = useBrowser(server);

let alice: User;
let bob: User;
let carol: User;
let full = "";
let dir = "";
let remote = "";

beforeAll(async () => {
  alice = await server.newUser("alice");
  bob = await server.newUser("bob");
  carol = await server.newUser("carol");
  const r = await pushedRepo(server, alice, "shop", { "src/main.ts": "export function main() {\n  return 42;\n}\n" });
  full = r.repo.fullName;
  dir = r.dir;
  remote = r.remote;
  expectStatus(await alice.api.put(`/api/v1/repos/${full}/collaborators`, { username: bob.username, role: "write" }), 200);
  expectStatus(await alice.api.put(`/api/v1/repos/${full}/collaborators`, { username: carol.username, role: "read" }), 200);
  await git(dir, "checkout", "-q", "-b", "feature");
  await commit(dir, { "src/main.ts": "export function main() {\n  return 43;\n}\n" }, "change the answer");
  await commit(dir, { "src/extra.ts": "export const extra = true;\n" }, "add extra");
  await git(dir, "push", "-q", remote, "feature");
});

async function openMR(page: Page) {
  await page.goto(`/${full}/merge_requests/1`);
  await expect(page.getByRole("heading", { name: /!1$/ })).toBeVisible();
}

describe("merge request flow", () => {
  test("open a merge request from the Branches page", async () => {
    const page = await browsing.page(alice);
    await page.goto(`/${full}/branches`);
    const row = page.getByRole("main").getByRole("listitem").filter({ hasText: "feature" });
    await row.getByRole("link", { name: "Merge request", exact: true }).click();
    await page.waitForURL(/\/merge_requests\/new/);
    await expect(page.getByRole("combobox", { name: "Source branch" })).toHaveValue("feature");
    await expect(page.getByRole("combobox", { name: "Target branch" })).toHaveValue("main");
    await page.getByLabel("Title").fill("Change the answer");
    await page.getByLabel("Description").fill("This makes it **bigger**.");
    await page.getByRole("button", { name: "Create merge request" }).click();
    await page.waitForURL(`${server.url}/${full}/merge_requests/1`);
    await expect(page.getByRole("heading", { name: "Change the answer !1" })).toBeVisible();
    await expect(page.getByRole("main").locator("strong", { hasText: "bigger" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Commits 2" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Files changed 2" })).toBeVisible();
  });

  test("comment on a line in the Changes tab", async () => {
    const page = await browsing.page(bob);
    await page.goto(`/${full}/merge_requests/1/changes`);
    const row = page.getByRole("row", { name: /\+ return 43;/ });
    await row.hover();
    await row.getByRole("button", { name: "Comment on this line" }).click();
    await page.getByPlaceholder("Comment on this line").fill("Why 43?");
    await page.getByRole("button", { name: "Comment", exact: true }).click();
    await expect(page.getByRole("main").getByText("Why 43?")).toBeVisible();
    await page.reload();
    await expect(page.getByRole("main").getByText("Why 43?")).toBeVisible();

    const mr = expectStatus(await alice.api.get(`/api/v1/repos/${full}/merge_requests/1`), 200);
    vexpect(mr.comments).toEqual([vexpect.objectContaining({ author: bob.username, body: "Why 43?", path: "src/main.ts", line: 2 })]);
  });

  test("side by side diff shows old and new lines next to each other, and the choice sticks", async () => {
    const page = await browsing.page(alice);
    await page.goto(`/${full}/merge_requests/1/changes`);
    await expect(page.getByRole("button", { name: "Inline" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Side by side" }).click();
    await expect(page.getByRole("button", { name: "Side by side" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("row", { name: /return 42;.*return 43;/ })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("button", { name: "Side by side" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Inline" }).click();
    await expect(page.getByRole("row", { name: /return 42;.*return 43;/ })).toHaveCount(0);
  });

  test("comments are markdown, with HTML and javascript links made harmless", async () => {
    const page = await browsing.page(bob);
    await openMR(page);
    await page.getByPlaceholder("Leave a comment. Markdown works.").fill("<script>window.pwned = 1</script>\n\n[click](javascript:alert(1)) `code` **strong**");
    await page.keyboard.press("Control+Enter");
    const main = page.getByRole("main");
    await expect(main.getByText("<script>window.pwned = 1</script>", { exact: false })).toBeVisible();
    await expect(main.locator("code", { hasText: "code" })).toBeVisible();
    await expect(main.locator("strong", { hasText: "strong" })).toBeVisible();
    await expect(main.locator('a[href^="javascript:"]')).toHaveCount(0);
    vexpect(await page.evaluate(() => (window as any).pwned)).toBeUndefined();
  });

  test("the author cannot approve, a reviewer can, a reader cannot merge", async () => {
    const author = await browsing.page(alice);
    await openMR(author);
    await expect(author.getByText("No approvals yet")).toBeVisible();
    await expect(author.getByRole("button", { name: "Approve" })).toHaveCount(0);

    const reviewer = await browsing.page(bob);
    await openMR(reviewer);
    await reviewer.getByRole("button", { name: "Approve" }).click();
    await expect(reviewer.getByText(`Approved by ${bob.username}`)).toBeVisible();
    await expect(reviewer.getByRole("button", { name: "Revoke approval" })).toBeVisible();

    const reader = await browsing.page(carol);
    await openMR(reader);
    await expect(reader.getByText(`Approved by ${bob.username}`)).toBeVisible();
    await expect(reader.getByRole("button", { name: "Approve" })).toHaveCount(0);
    await expect(reader.getByRole("button", { name: "Merge" })).toHaveCount(0);
    await expect(reader.getByRole("button", { name: "Close" })).toHaveCount(0);
  });

  test("close and reopen", async () => {
    const page = await browsing.page(alice);
    await openMR(page);
    await page.getByRole("button", { name: "Close" }).click();
    await expect(page.getByText("This merge request is closed.")).toBeVisible();
    vexpect(expectStatus(await alice.api.get(`/api/v1/repos/${full}/merge_requests/1`), 200).state).toBe("closed");
    await page.goto(`/${full}/merge_requests?state=closed`);
    await expect(page.getByRole("main").getByRole("link", { name: /Change the answer/ })).toBeVisible();

    await openMR(page);
    await page.getByRole("button", { name: "Reopen" }).click();
    await expect(page.getByRole("button", { name: "Merge" })).toBeVisible();
    vexpect(expectStatus(await alice.api.get(`/api/v1/repos/${full}/merge_requests/1`), 200).state).toBe("open");
  });

  test("squash merge makes one commit and deletes the branch", async () => {
    const page = await browsing.page(alice);
    await openMR(page);
    await page.getByRole("checkbox", { name: "Squash commits into one" }).check();
    await expect(page.getByRole("checkbox", { name: /Delete feature after the merge/ })).toBeChecked();
    await page.getByRole("button", { name: "Merge" }).click();
    await expect(page.getByText(`Merged by ${alice.username}.`)).toBeVisible();

    await waitFor(async () => (await alice.api.get(`/api/v1/repos/${full}/merge_requests/1`)).json?.state === "merged");
    await git(dir, "fetch", "-q", "--prune", remote, "+refs/heads/*:refs/remotes/o/*");
    vexpect((await git(dir, "log", "-1", "--format=%P", "refs/remotes/o/main")).split(" ")).toHaveLength(1);
    vexpect(await git(dir, "log", "-1", "--format=%s", "refs/remotes/o/main")).toBe("Change the answer (!1)");
    vexpect(await git(dir, "branch", "-r")).not.toContain("o/feature");

    // The merged merge request keeps its diff after the branch is gone.
    await page.goto(`/${full}/merge_requests/1/changes`);
    await expect(page.getByRole("row", { name: /\+ return 43;/ })).toBeVisible();
    await page.goto(`/${full}/merge_requests?state=merged`);
    await expect(page.getByRole("main").getByRole("link", { name: /Change the answer/ })).toBeVisible();
  });
});
