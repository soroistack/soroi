import { afterEach, describe, expect, test } from "bun:test";
import { CORE, github, google, password } from "../src/index.js";
import { Browser, jwt, mockFetch, setup } from "./helpers.js";

let restore = () => {};
afterEach(() => restore());

const { auth } = setup({
  methods: [password(), google("google-client", "google-secret"), github("gh-client", "gh-secret")],
  pages: { signIn: "/login", afterSignIn: "/app" },
});

type GoogleClaims = Record<string, unknown>;

/** Starts a Google login, fakes Google's answer, and returns the callback response. */
async function googleLogin(browser: Browser<typeof auth>, claims: (nonce: string) => GoogleClaims, start = "/auth/google?next=/app/x") {
  const started = await browser.get(start);
  expect(started.status).toBe(302);
  const authorize = new URL(started.headers.get("location")!);
  expect(authorize.origin + authorize.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
  expect(authorize.searchParams.get("code_challenge_method")).toBe("S256");
  expect(authorize.searchParams.get("redirect_uri")).toBe("https://app.example.test/auth/google/callback");
  const nonce = authorize.searchParams.get("nonce")!;
  const state = authorize.searchParams.get("state")!;
  let tokenRequest: URLSearchParams | undefined;
  restore = mockFetch(async (url, init) => {
    expect(url.toString()).toBe("https://oauth2.googleapis.com/token");
    tokenRequest = new URLSearchParams(String(init.body));
    return Response.json({ id_token: jwt(claims(nonce)), access_token: "x" });
  });
  const response = await browser.get(`/auth/google/callback?code=abc&state=${state}`);
  restore();
  return { response, tokenRequest };
}

const goodClaims = (sub: string, email: string) => (nonce: string) => ({
  iss: "https://accounts.google.com",
  aud: "google-client",
  exp: Math.floor(Date.now() / 1000) + 600,
  nonce,
  sub,
  email,
  email_verified: true,
  name: "Google User",
  picture: "https://example.test/p.png",
});

describe("Google", () => {
  test("a new user signs up, lands on next, and the code verifier is sent", async () => {
    const browser = new Browser(auth);
    const { response, tokenRequest } = await googleLogin(browser, goodClaims("g-1", "Gina@Example.com"));
    expect(response.headers.get("location")).toBe("/app/x");
    expect(tokenRequest?.get("code_verifier")?.length).toBeGreaterThan(40);
    const user = await browser.call((a) => a.user(), { method: "GET" });
    expect(user).toMatchObject({ email: "gina@example.com", emailVerified: true, name: "Google User", hasPassword: false });
    const session = await browser.call((a) => a.session(), { method: "GET" });
    expect(session?.session.method).toBe("google");
  });

  test("the same Google account signs in to the same user", async () => {
    const browser = new Browser(auth);
    await googleLogin(browser, goodClaims("g-1", "changed@example.com"));
    expect((await browser.call((a) => a.user(), { method: "GET" }))?.email).toBe("gina@example.com");
  });

  for (const [name, change] of [
    ["wrong nonce", { nonce: "other" }],
    ["wrong audience", { aud: "someone-else" }],
    ["wrong issuer", { iss: "https://evil.example" }],
    ["expired token", { exp: 1000 }],
  ] as const) {
    test(`${name} fails`, async () => {
      const browser = new Browser(auth);
      const { response } = await googleLogin(browser, (nonce) => ({ ...goodClaims("g-9", "x@example.com")(nonce), ...change }));
      expect(response.headers.get("location")).toBe("https://app.example.test/login?error=oauth_failed");
      expect(await browser.call((a) => a.user(), { method: "GET" })).toBeNull();
    });
  }

  test("an unverified Google e-mail is refused", async () => {
    const { response } = await googleLogin(new Browser(auth), (n) => ({ ...goodClaims("g-2", "u@example.com")(n), email_verified: false }));
    expect(response.headers.get("location")).toContain("error=oauth_email_unverified");
  });

  test("a wrong state or a missing flow cookie fails", async () => {
    const browser = new Browser(auth);
    await browser.get("/auth/google");
    expect((await browser.get("/auth/google/callback?code=abc&state=forged")).headers.get("location")).toContain("error=oauth_failed");
    const fresh = new Browser(auth);
    expect((await fresh.get("/auth/google/callback?code=abc&state=x")).headers.get("location")).toContain("error=oauth_failed");
  });

  test("the user cancelling at Google gives oauth_denied", async () => {
    const browser = new Browser(auth);
    await browser.get("/auth/google");
    expect((await browser.get("/auth/google/callback?error=access_denied")).headers.get("location")).toContain("error=oauth_denied");
  });

  test("an open redirect in next is ignored", async () => {
    const { response } = await googleLogin(new Browser(auth), goodClaims("g-3", "r@example.com"), "/auth/google?next=//evil.com");
    expect(response.headers.get("location")).toBe("/app");
  });

  test("Google takes over an unverified password sign-up with the same e-mail", async () => {
    const attacker = new Browser(auth);
    await attacker.call((a) => a.password.signUp({ email: "victim@example.com", password: "attacker password" }));
    const victim = new Browser(auth);
    await googleLogin(victim, goodClaims("g-victim", "victim@example.com"));
    const user = await victim.call((a) => a.user(), { method: "GET" });
    expect(user).toMatchObject({ email: "victim@example.com", emailVerified: true, hasPassword: false });
    const result = await attacker.call((a) => a.password.signIn({ email: "victim@example.com", password: "attacker password" }));
    expect(result).toEqual({ ok: false, error: "invalid_credentials" });
  });

  test("Google links to a verified password account and keeps the password", async () => {
    await auth.users.create({ email: "both@example.com", password: "my real password" });
    const browser = new Browser(auth);
    await googleLogin(browser, goodClaims("g-both", "both@example.com"));
    const linked = await browser.call((a) => a.account.linked(), { method: "GET" });
    expect(linked.hasPassword).toBe(true);
    expect(linked.accounts.map((x) => x.provider)).toEqual(["google"]);
  });

  test("linking while signed in, and the last method cannot be removed", async () => {
    const browser = new Browser(auth);
    await googleLogin(browser, goodClaims("g-link", "linker@example.com"));
    expect(await browser.call((a) => a.account.unlink({ provider: "google" }))).toEqual({ ok: false, error: "last_sign_in_method" });

    // A second Google identity linked to the same user, then the first can go.
    const started = await browser.get("/auth/google?link=1&next=/settings");
    const authorize = new URL(started.headers.get("location")!);
    restore = mockFetch(async () =>
      Response.json({ id_token: jwt(goodClaims("g-link-2", "other@example.com")(authorize.searchParams.get("nonce")!)) }),
    );
    const done = await browser.get(`/auth/google/callback?code=c&state=${authorize.searchParams.get("state")}`);
    restore();
    expect(done.headers.get("location")).toBe("/settings");
    expect((await browser.call((a) => a.account.linked(), { method: "GET" })).accounts.length).toBe(2);

    const intruder = new Browser(auth);
    await googleLogin(intruder, goodClaims("g-intruder", "intruder@example.com"));
    const linkStart = await intruder.get("/auth/google?link=1&next=/settings");
    const linkAuthorize = new URL(linkStart.headers.get("location")!);
    restore = mockFetch(async () =>
      Response.json({ id_token: jwt(goodClaims("g-link", "linker@example.com")(linkAuthorize.searchParams.get("nonce")!)) }),
    );
    const refused = await intruder.get(`/auth/google/callback?code=c&state=${linkAuthorize.searchParams.get("state")}`);
    expect(refused.headers.get("location")).toBe("https://app.example.test/settings?error=account_linked_elsewhere");
  });
});

describe("GitHub", () => {
  async function githubLogin(browser: Browser<typeof auth>, emails: { email: string; primary: boolean; verified: boolean }[]) {
    const started = await browser.get("/auth/github");
    const authorize = new URL(started.headers.get("location")!);
    expect(authorize.hostname).toBe("github.com");
    restore = mockFetch(async (url) => {
      if (url.hostname === "github.com") return Response.json({ access_token: "gh-token" });
      if (url.pathname === "/user") return Response.json({ id: 42, login: "octo", name: null, avatar_url: null });
      if (url.pathname === "/user/emails") return Response.json(emails);
      return new Response("unexpected", { status: 500 });
    });
    const response = await browser.get(`/auth/github/callback?code=c&state=${authorize.searchParams.get("state")}`);
    restore();
    return response;
  }

  test("uses the verified primary e-mail", async () => {
    const browser = new Browser(auth);
    const response = await githubLogin(browser, [
      { email: "secondary@example.com", primary: false, verified: true },
      { email: "octo@example.com", primary: true, verified: true },
    ]);
    expect(response.headers.get("location")).toBe("/app");
    expect(await browser.call((a) => a.user(), { method: "GET" })).toMatchObject({ email: "octo@example.com", name: "octo" });
  });

  test("an unverified primary e-mail is refused", async () => {
    await auth[CORE].db.query(`delete from ${auth[CORE].s}.accounts where provider = 'github'`);
    const response = await githubLogin(new Browser(auth), [{ email: "new-octo@example.com", primary: true, verified: false }]);
    expect(response.headers.get("location")).toContain("error=oauth_email_unverified");
  });
});

test("a method without credentials is off", async () => {
  const { auth: noGoogle } = setup({ methods: [google(undefined, undefined)] });
  const response = await new Browser(noGoogle).get("/auth/google");
  expect(response.headers.get("location")).toContain("error=method_disabled");
});
