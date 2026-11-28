import { afterAll, beforeAll, describe, test } from "vitest";
import { expect, useBrowser, type Page } from "../harness/browser";
import { startFakeOIDC, type FakeOIDC } from "../harness/fake-oidc";
import { useServer, type User } from "../harness/server";

let sso: FakeOIDC;
beforeAll(async () => {
  sso = await startFakeOIDC();
});
afterAll(async () => {
  await sso?.close();
});

// Sign-up is closed. Your own SSO still creates accounts, because it decides who may log in.
const server = useServer(() => ({
  openSignup: false,
  flags: ["--oidc-issuer", sso.issuer, "--oidc-client-id", sso.clientId, "--oidc-client-secret", sso.clientSecret, "--oidc-name", "Fake SSO"],
}));
const browsing = useBrowser(server);

let bob: User;
beforeAll(async () => {
  bob = await server.newUser("bob");
});

// ssoLogin starts at a page that needs a login, then logs in with the SSO button.
async function ssoLogin(claims: Record<string, unknown>, opts: { forge?: boolean } = {}): Promise<Page> {
  sso.userinfo = claims;
  sso.forgeState = opts.forge ?? false;
  const page = await browsing.page();
  await page.goto("/settings/tokens");
  await page.waitForURL(/\/login\?next=/);
  await page.getByRole("link", { name: "Continue with Fake SSO" }).click();
  await page.waitForLoadState("networkidle");
  return page;
}

async function expectLoggedInAs(page: Page, username: string) {
  await page.getByRole("button", { name: "Account menu" }).click();
  await expect(page.getByRole("menu").getByText(username, { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
}

describe("OIDC login", () => {
  test("the login page offers the provider", async () => {
    const page = await browsing.page();
    await page.goto("/login");
    await expect(page.getByRole("link", { name: "Continue with Fake SSO" })).toBeVisible();
  });

  test("a new person gets an account on first login, and the same one the next time", async () => {
    const claims = { sub: "u-1", email: "dana@example.test", email_verified: true, preferred_username: "Dana Smith" };
    const page = await ssoLogin(claims);
    await expect(page).toHaveURL(/\/settings\/tokens$/);
    await expectLoggedInAs(page, "dana-smith");

    const again = await ssoLogin(claims);
    await expectLoggedInAs(again, "dana-smith");
  });

  test("a verified email logs in to the account with that email", async () => {
    const page = await ssoLogin({ sub: "u-2", email: bob.email, email_verified: true, preferred_username: "someone-else" });
    await expectLoggedInAs(page, bob.username);
  });

  test("an unverified email does not take over the account with that email", async () => {
    const page = await ssoLogin({ sub: "u-3", email: bob.email, email_verified: false, preferred_username: bob.username });
    await page.getByRole("button", { name: "Account menu" }).click();
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    await expect(menu.getByText(bob.username, { exact: true })).toHaveCount(0);
  });

  test("a forged state is refused with a message", async () => {
    const page = await ssoLogin({ sub: "u-4", email: "eve@example.test", email_verified: true }, { forge: true });
    await expect(page).toHaveURL(/\/login\?error=state$/);
    await expect(page.getByRole("alert")).toHaveText("The login could not be checked. Try again.");
    await expect(page.getByRole("button", { name: "Account menu" })).toHaveCount(0);
  });

  test("a provider that does not confirm the login is refused", async () => {
    const secret = sso.clientSecret;
    sso.clientSecret = "rotated";
    try {
      const page = await ssoLogin({ sub: "u-5", email: "frank@example.test", email_verified: true });
      await expect(page).toHaveURL(/\/login\?error=exchange$/);
      await expect(page.getByRole("alert")).toBeVisible();
      await expect(page.getByRole("button", { name: "Account menu" })).toHaveCount(0);
    } finally {
      sso.clientSecret = secret;
    }
  });

  test("the login page shows only known error codes, never text from the link", async () => {
    const page = await browsing.page();
    await page.goto("/login?error=" + encodeURIComponent("<b>hi</b>"));
    await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(page.getByText("hi")).toHaveCount(0);
  });

  // Google and Proton have fixed issuer URLs (accounts.google.com, app.simplelogin.io), and no flag points them
  // at a fake provider. Only the --oidc-issuer provider can be tested, and it always creates accounts.
  test.skip("Google and Proton follow the sign-up setting: with closed sign-up a new person is refused", () => {});
});
