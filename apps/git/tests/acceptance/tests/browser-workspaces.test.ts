import { beforeAll, describe, expect as vexpect, test } from "vitest";
import { expectStatus } from "../harness/api";
import { expect, useBrowser, type Page } from "../harness/browser";
import { pushedRepo } from "../harness/git";
import { useServer, type User } from "../harness/server";

const server = useServer();
const browsing = useBrowser(server);

let owner: User;
let member: User;

beforeAll(async () => {
  owner = await server.newUser("owner");
  member = await server.newUser("member");
});

async function switcher(page: Page) {
  await page.getByRole("button", { name: "Switch workspace" }).click();
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  return menu;
}

describe("workspaces", () => {
  test("the switcher lists the personal workspace and makes a new one", async () => {
    const page = await browsing.page(owner);
    await page.goto("/");
    let menu = await switcher(page);
    await expect(menu.getByRole("link", { name: new RegExp(`^${owner.username}\\s*Personal`) })).toBeVisible();
    await menu.getByRole("link", { name: "New workspace" }).click();
    await page.waitForURL(/\/new\/workspace$/);
    await page.getByLabel("Path").fill("acme");
    await page.getByLabel(/^Name/).fill("Acme Inc");
    await page.getByRole("button", { name: "Create workspace" }).click();
    // A new workspace opens on its members, to invite people next.
    await page.waitForURL(`${server.url}/acme?tab=members`);
    await expect(page.getByRole("button", { name: "Switch workspace" })).toContainText("Acme Inc");

    menu = await switcher(page);
    const links = menu.getByRole("link");
    await expect(links.nth(0)).toContainText(owner.username);
    await expect(links.nth(0)).toContainText("Personal");
    await expect(links.nth(1)).toContainText("Acme Inc");
    await expect(links.nth(1)).toContainText("Owner");
    await menu.getByRole("link", { name: new RegExp(`^${owner.username}`) }).click();
    await page.waitForURL(`${server.url}/${owner.username}`);
  });

  test("an owner adds a member; the member sees members but not settings", async () => {
    const page = await browsing.page(owner);
    await page.goto("/acme?tab=members");
    await page.getByPlaceholder("Username").fill("no-such-user");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await page.getByPlaceholder("Username").fill(member.username);
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByRole("main").getByRole("listitem").filter({ hasText: member.username })).toBeVisible();
    vexpect((expectStatus(await member.api.get("/api/v1/workspaces"), 200) as any[]).map((w) => w.slug)).toContain("acme");

    const theirs = await browsing.page(member);
    await theirs.goto("/acme");
    await expect(theirs.getByRole("link", { name: /^Members/ })).toBeVisible();
    await expect(theirs.getByRole("link", { name: /^Settings/ })).toHaveCount(0);
    await theirs.goto("/acme?tab=members");
    await expect(theirs.getByRole("main").getByRole("listitem").filter({ hasText: owner.username })).toContainText("Owner");
    await expect(theirs.getByPlaceholder("Username")).toHaveCount(0);
    // The settings tab falls back to the repository list for a member.
    await theirs.goto("/acme?tab=settings");
    await expect(theirs.getByRole("button", { name: "Delete this workspace" })).toHaveCount(0);

    const menu = await switcher(theirs);
    await expect(menu.getByRole("link", { name: /Acme Inc/ })).toContainText("Member");
  });

  test("an owner renames the workspace; only an empty one can be deleted", async () => {
    const page = await browsing.page(owner);
    await page.goto("/acme?tab=settings");
    await page.getByLabel(/^Name/).fill("Acme Corp");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("button", { name: "Switch workspace" })).toContainText("Acme Corp");

    await pushedRepo(server, member, "site", undefined, { namespace: "acme" });
    await page.goto("/acme?tab=settings");
    await expect(page.getByRole("button", { name: "Delete this workspace" })).toBeDisabled();

    expectStatus(await owner.api.post("/api/v1/workspaces", { slug: "empty-ws", name: "Empty" }), 200);
    await page.goto("/empty-ws?tab=settings");
    await page.getByRole("button", { name: "Delete this workspace" }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/empty-ws"));
    vexpect((expectStatus(await owner.api.get("/api/v1/workspaces"), 200) as any[]).map((w) => w.slug)).not.toContain("empty-ws");
  });

  test("a workspace page lists its repositories, and new repositories can go there", async () => {
    const page = await browsing.page(member);
    await page.goto("/acme");
    await expect(page.getByRole("main").getByRole("link", { name: /^site/ })).toBeVisible();
    await page.goto("/new");
    await page.getByRole("combobox", { name: "Workspace" }).selectOption("acme");
    await page.getByLabel("Name", { exact: true }).fill("api");
    await page.getByRole("button", { name: "Create repository" }).click();
    await page.waitForURL(`${server.url}/acme/api`);
  });
});
