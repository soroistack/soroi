import { afterAll, beforeAll, describe, expect as vexpect, test } from "vitest";
import { client } from "../harness/api";
import { backgroundLuminance, contrast, expect, useBrowser } from "../harness/browser";
import { startServer, useServer, type Server } from "../harness/server";

// No users and closed sign-up: only the first person can sign up.
const server = useServer({ admin: false, openSignup: false, flags: ["--source-url", "https://example.test/plaingit.git", "--name", "Acme Git"] });
const browsing = useBrowser(server);

describe("a new instance", () => {
  test("the first visitor is sent to create the admin account, and becomes the admin", async () => {
    const page = await browsing.page();
    await page.goto("/");
    await page.waitForURL(/\/signup$/);
    await expect(page.getByRole("heading", { name: "Create the admin account" })).toBeVisible();
    await page.getByLabel("Username").fill("founder");
    await page.getByLabel("Email").fill("founder@example.test");
    await page.getByLabel("Password").fill("founder-password");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL(/\/settings\/keys$/);
    await page.getByRole("button", { name: "Account menu" }).click();
    await expect(page.getByRole("menu")).toContainText("founder");
    await expect(page.getByRole("menu")).toContainText("Instance admin");

    const token = await server.cli("token", "create", "--username", "founder");
    vexpect((await client(server.url, token).get("/api/v1/user")).json).toEqual({ username: "founder", isAdmin: true });
  });

  test("logged-out visitors see the landing page with the download command", async () => {
    const page = await browsing.page();
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Git hosting with nothing extra." })).toBeVisible();
    await expect(page).toHaveTitle(/Acme Git/);
    await expect(page.getByText(`curl -fLo plaingit ${server.url}/download/plaingit`)).toBeVisible();
    await expect(page.getByText("git clone https://example.test/plaingit.git plaingit")).toBeVisible();
    // Sign-up is closed, so the landing page offers a login instead of an account.
    await expect(page.getByRole("main").getByRole("link", { name: "Log in" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Create an account" })).toHaveCount(0);

    const res = await fetch(server.url + "/download/plaingit");
    vexpect(res.status).toBe(200);
    vexpect(res.headers.get("content-disposition")).toMatch(/attachment; filename="plaingit-/);
    vexpect((await res.arrayBuffer()).byteLength).toBeGreaterThan(1_000_000);
  });

  test("the landing page is readable in dark mode", async () => {
    const page = await browsing.page(undefined, { colorScheme: "dark" });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    vexpect(await backgroundLuminance(page)).toBeLessThan(0.2);
    vexpect(await contrast(page.getByRole("heading", { level: 1 }))).toBeGreaterThan(7);
    vexpect(await contrast(page.getByText(/Push over SSH or HTTPS/))).toBeGreaterThan(4.5);
  });

  test("after the first user, sign-up is closed", async () => {
    const page = await browsing.page();
    await page.goto("/signup");
    await expect(page.getByRole("heading", { name: "Sign up is closed" })).toBeVisible();
    await expect(page.getByLabel("Username")).toHaveCount(0);
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Sign up" })).toHaveCount(0);
  });
});

describe("log in and out", () => {
  test("a wrong password shows an error; the right one logs in and returns to the page asked for", async () => {
    await server.cli("user", "create", "--username", "mari", "--email", "mari@example.test", "--password", "mari-password");
    const page = await browsing.page();
    await page.goto("/settings/tokens");
    await page.waitForURL(/\/login\?next=/);
    await page.getByLabel(/username or email/i).fill("mari");
    await page.getByLabel(/^password/i).fill("not-her-password");
    await page.getByRole("button", { name: /^log in$/i }).click();
    await expect(page.getByRole("alert")).toHaveText("Wrong username or password");

    // The email works as the login too.
    await page.getByLabel(/username or email/i).fill("mari@example.test");
    await page.getByLabel(/^password/i).fill("mari-password");
    await page.getByRole("button", { name: /^log in$/i }).click();
    await page.waitForURL(/\/settings\/tokens$/);
    await expect(page.getByRole("heading", { name: "Access tokens" })).toBeVisible();

    await page.getByRole("button", { name: "Account menu" }).click();
    await expect(page.getByRole("menu")).toContainText("Member");
    await page.getByRole("menu").getByRole("button", { name: "Log out" }).click();
    await page.waitForURL(server.url + "/");
    await expect(page.getByRole("button", { name: "Account menu" })).toHaveCount(0);
    await page.goto("/settings/tokens");
    await page.waitForURL(/\/login/);
  });
});

describe("open sign-up", () => {
  let open: Server;
  beforeAll(async () => {
    open = await startServer({ openSignup: true });
  });
  afterAll(async () => {
    await open?.stop();
  });

  test("with --open-signup anyone can sign up, as a member", async () => {
    const page = await browsing.page();
    await page.goto(open.url + "/");
    await page.getByRole("link", { name: "Create an account" }).click();
    await page.waitForURL(/\/signup$/);
    await expect(page.getByRole("heading", { name: "Create an account" })).toBeVisible();
    await page.getByLabel("Username").fill("newbie");
    await page.getByLabel("Email").fill("newbie@example.test");
    await page.getByLabel("Password").fill("newbie-password");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL(/\/settings\/keys$/);
    await page.getByRole("button", { name: "Account menu" }).click();
    await expect(page.getByRole("menu")).toContainText("Member");

    // A taken username is refused.
    const again = await browsing.page();
    await again.goto(open.url + "/signup");
    await again.getByLabel("Username").fill("newbie");
    await again.getByLabel("Email").fill("other@example.test");
    await again.getByLabel("Password").fill("other-password");
    await again.getByRole("button", { name: "Create account" }).click();
    await expect(again.getByRole("alert")).toBeVisible();
  });
});
