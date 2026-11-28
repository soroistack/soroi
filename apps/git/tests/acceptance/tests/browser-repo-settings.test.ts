import { describe, expect as vexpect, test } from "vitest";
import { expectStatus } from "../harness/api";
import { expect, useBrowser } from "../harness/browser";
import { commit, git, pushedRepo } from "../harness/git";
import { useServer } from "../harness/server";
import { sign, useSink } from "../harness/webhook-sink";

const server = useServer();
const browsing = useBrowser(server);
const sink = useSink();

describe("repository settings", () => {
  test("collaborators are added and removed in settings", async () => {
    const alice = await server.newUser("alice");
    const bob = await server.newUser("bob");
    const { repo } = await pushedRepo(server, alice, "team");
    const page = await browsing.page(alice);
    await page.goto(`/${repo.fullName}/settings`);
    await page.getByRole("textbox", { name: "Username" }).fill(bob.username);
    await page.getByRole("combobox", { name: "Role" }).last().selectOption("read");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    const row = page.getByRole("main").getByRole("listitem").filter({ hasText: bob.username });
    await expect(row).toBeVisible();
    expectStatus(await bob.api.get(`/api/v1/repos/${repo.fullName}`), 200);

    await row.getByRole("button", { name: "Remove" }).click();
    await expect(row).toHaveCount(0);
    vexpect((await bob.api.get(`/api/v1/repos/${repo.fullName}`)).status).toBe(404);
  });

  test("a webhook added in settings gets pushes, a test delivery, and lists its deliveries", async () => {
    const alice = await server.newUser("alice");
    const r = await pushedRepo(server, alice, "hooked");
    const page = await browsing.page(alice);
    await page.goto(`/${r.repo.fullName}/settings`);
    await page.getByLabel("Payload URL").fill(sink.url);
    await page.getByLabel(/^Secret/).fill("from-ui");
    await page.getByRole("checkbox", { name: "Merge requests" }).uncheck();
    await page.getByRole("button", { name: "Add webhook" }).click();
    const hook = page.getByRole("main").getByRole("listitem").filter({ hasText: sink.url });
    await expect(hook).toContainText("Signed");

    await hook.getByRole("button", { name: "Test" }).click();
    const ping = await sink.next((d) => d.event === "ping" && d.body?.repository?.full_name === r.repo.fullName);
    vexpect(ping.signature).toBe(sign("from-ui", ping.raw));
    await expect(hook).toContainText("200");
    await expect(hook).toContainText("ping");

    const next = await commit(r.dir, { "x.txt": "x\n" }, "x");
    await git(r.dir, "push", "-q", r.remote, "main");
    await sink.next((d) => d.event === "push" && d.body?.after === next);

    await hook.getByRole("button", { name: "Delete" }).click();
    await expect(hook).toHaveCount(0);
  });

  test("default branch, visibility and name", async () => {
    const alice = await server.newUser("alice");
    const r = await pushedRepo(server, alice, "old-name");
    await git(r.dir, "checkout", "-q", "-b", "dev");
    await commit(r.dir, { "dev.txt": "d\n" }, "dev");
    await git(r.dir, "push", "-q", r.remote, "dev");
    const page = await browsing.page(alice);
    await page.goto(`/${r.repo.fullName}/settings`);
    await page.getByRole("combobox", { name: /^Default branch/ }).selectOption("dev");
    await page.getByRole("combobox", { name: "Visibility" }).selectOption("public");
    await page.getByLabel(/^Name/).fill("new-name");
    await page.getByRole("button", { name: "Save" }).click();
    await page.waitForURL(`${server.url}/${alice.username}/new-name/settings`);

    const repo = expectStatus(await server.anon.get(`/api/v1/repos/${alice.username}/new-name`), 200);
    vexpect(repo).toMatchObject({ defaultBranch: "dev", isPrivate: false, cloneHttp: `${server.url}/${alice.username}/new-name.git` });
    vexpect((await alice.api.get(`/api/v1/repos/${alice.username}/old-name`)).status).toBe(404);
    await page.goto(`/${alice.username}/new-name`);
    await expect(page.getByRole("button", { name: "dev", exact: true })).toBeVisible();
  });

  test("deleting needs the full name typed in", async () => {
    const alice = await server.newUser("alice");
    const { repo } = await pushedRepo(server, alice, "doomed");
    const page = await browsing.page(alice);
    await page.goto(`/${repo.fullName}/settings`);
    const del = page.getByRole("button", { name: "Delete this repository" });
    await expect(del).toBeDisabled();
    await page.getByLabel(/to confirm/).fill("doomed");
    await expect(del).toBeDisabled();
    await page.getByLabel(/to confirm/).fill(repo.fullName);
    await del.click();
    await page.waitForURL(`${server.url}/`);
    vexpect((await alice.api.get(`/api/v1/repos/${repo.fullName}`)).status).toBe(404);
  });

  test("only repo admins see settings", async () => {
    const alice = await server.newUser("alice");
    const writer = await server.newUser("writer");
    const { repo } = await pushedRepo(server, alice, "guarded");
    expectStatus(await alice.api.put(`/api/v1/repos/${repo.fullName}/collaborators`, { username: writer.username, role: "write" }), 200);
    const page = await browsing.page(writer);
    await page.goto(`/${repo.fullName}`);
    await expect(page.getByRole("link", { name: "Files", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Settings", exact: true })).toHaveCount(0);
    const res = await page.goto(`/${repo.fullName}/settings`);
    vexpect(res?.status()).toBe(404);
  });
});
