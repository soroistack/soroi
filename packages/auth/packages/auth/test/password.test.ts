import { describe, expect, test } from "bun:test";
import { CORE, allowlist, password } from "../src/index.js";
import { Browser, setup } from "./helpers.js";

describe("sign-up with e-mail verification", () => {
  const { auth, sent, lastLink } = setup();

  test("sign-up sends a link, the link signs in, sign-in works after", async () => {
    const browser = new Browser(auth);
    const result = await browser.call((a) => a.password.signUp({ email: " New@Example.com ", password: "long enough pw", name: "Ann" }));
    expect(result).toEqual({ ok: true, next: "verify_email" });
    expect(sent.at(-1)?.to).toBe("new@example.com");

    const early = await browser.call((a) => a.password.signIn({ email: "new@example.com", password: "long enough pw" }));
    expect(early).toEqual({ ok: false, error: "email_not_verified" });

    const response = await browser.get(new URL(lastLink().url).pathname + new URL(lastLink().url).search);
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/");
    const user = await browser.call((a) => a.user(), { method: "GET" });
    expect(user?.email).toBe("new@example.com");
    expect(user?.emailVerified).toBe(true);
    expect(user?.name).toBe("Ann");

    const again = await browser.get(new URL(lastLink().url).pathname + new URL(lastLink().url).search);
    expect(again.headers.get("location")).toContain("error=");

    const other = new Browser(auth);
    const signIn = await other.call((a) => a.password.signIn({ email: "new@example.com", password: "long enough pw", next: "/app" }));
    expect(signIn).toEqual({ ok: true, next: "signed_in", redirectTo: "/app" });
  });

  test("next from sign-up comes back after the link, and a foreign next is dropped", async () => {
    const browser = new Browser(auth);
    await browser.call((a) => a.password.signUp({ email: "invited@example.com", password: "long enough pw", next: "/invite?token=abc" }));
    const { url } = lastLink();
    expect(new URL(url).searchParams.get("next")).toBe("/invite?token=abc");
    const response = await browser.get(new URL(url).pathname + new URL(url).search);
    expect(response.headers.get("location")).toBe("/invite?token=abc");

    const other = new Browser(auth);
    await other.call((a) => a.password.signUp({ email: "foreign@example.com", password: "long enough pw", next: "https://evil.example/x" }));
    expect(new URL(lastLink().url).searchParams.get("next")).toBeNull();
    const forged = new URL(lastLink().url);
    forged.searchParams.set("next", "https://evil.example/x");
    const landed = await other.get(forged.pathname + forged.search);
    expect(landed.headers.get("location")).toBe("/");
  });

  test("a verification link opened in another browser verifies but does not sign in", async () => {
    const signup = new Browser(auth);
    await signup.call((a) => a.password.signUp({ email: "elsewhere@example.com", password: "long enough pw" }));
    const { url } = lastLink();
    const other = new Browser(auth);
    const response = await other.get(new URL(url).pathname + new URL(url).search);
    expect(response.headers.get("location")).toBe("https://app.example.test/login?verified=reset");
    expect(await other.call((a) => a.user(), { method: "GET" })).toBeNull();
    expect((await auth.users.byEmail("elsewhere@example.com"))?.emailVerified).toBe(true);
  });

  test("sign-up with a taken e-mail looks the same and mails the owner", async () => {
    const count = sent.length;
    const result = await new Browser(auth).call((a) => a.password.signUp({ email: "new@example.com", password: "another long pw" }));
    expect(result).toEqual({ ok: true, next: "verify_email" });
    expect(sent.length).toBe(count + 1);
    expect(sent.at(-1)?.subject).toContain("already have");
  });

  test("validation errors", async () => {
    const b = new Browser(auth);
    expect(await b.call((a) => a.password.signUp({ email: "nope", password: "long enough pw" }))).toEqual({ ok: false, error: "invalid_email" });
    expect(await b.call((a) => a.password.signUp({ email: "a@b.co", password: "short" }))).toEqual({ ok: false, error: "weak_password" });
    expect(await b.call((a) => a.password.signUp({ email: "a@b.co", password: "x".repeat(300) }))).toEqual({ ok: false, error: "password_too_long" });
    expect(await b.call((a) => a.password.signUp({ email: 5 as never, password: "long enough pw" }))).toEqual({ ok: false, error: "invalid_input" });
  });

  test("wrong password and unknown e-mail give the same error", async () => {
    const b = new Browser(auth, undefined, "198.51.100.7");
    expect(await b.call((a) => a.password.signIn({ email: "new@example.com", password: "wrong password" }))).toEqual({ ok: false, error: "invalid_credentials" });
    expect(await b.call((a) => a.password.signIn({ email: "ghost@example.com", password: "wrong password" }))).toEqual({ ok: false, error: "invalid_credentials" });
  });

  test("calls from another site are refused", async () => {
    const evil = new Browser(auth, "https://evil.example");
    expect(await evil.call((a) => a.password.signIn({ email: "new@example.com", password: "long enough pw" }))).toEqual({ ok: false, error: "forbidden_origin" });
    const fetchSite = new Browser(auth);
    const result = await fetchSite.call((a) => a.password.signIn({ email: "new@example.com", password: "long enough pw" }), {
      method: "POST",
      headers: { "sec-fetch-site": "cross-site" },
    });
    expect(result).toEqual({ ok: false, error: "forbidden_origin" });
  });

  test("sign-in is rate limited per e-mail", async () => {
    await auth.users.create({ email: "limited@example.com", password: "long enough pw" });
    let last: unknown;
    for (let i = 0; i < 11; i++) {
      const b = new Browser(auth, undefined, `192.0.2.${i}`);
      last = await b.call((a) => a.password.signIn({ email: "limited@example.com", password: "wrong password" }));
    }
    expect(last).toEqual({ ok: false, error: "rate_limited" });
  });
});

describe("password reset", () => {
  const { auth, sent, lastLink } = setup({ pages: { resetPassword: "/reset" } });

  test("reset link sets a new password once and signs out other sessions", async () => {
    await auth.users.create({ email: "r@example.com", password: "old password 1" });
    const old = new Browser(auth);
    await old.call((a) => a.password.signIn({ email: "r@example.com", password: "old password 1" }));
    expect((await old.call((a) => a.user(), { method: "GET" }))?.email).toBe("r@example.com");

    const b = new Browser(auth);
    expect(await b.call((a) => a.password.requestReset({ email: "r@example.com" }))).toEqual({ ok: true });
    const { url, token } = lastLink();
    expect(url.startsWith("https://app.example.test/reset?token=")).toBe(true);

    expect(await b.call((a) => a.password.reset({ token, password: "new password 1" }))).toEqual({ ok: true });
    expect(await b.call((a) => a.password.reset({ token, password: "new password 2" }))).toEqual({ ok: false, error: "invalid_token" });
    expect(await old.call((a) => a.user(), { method: "GET" })).toBeNull();
    expect(await b.call((a) => a.password.signIn({ email: "r@example.com", password: "old password 1" }))).toEqual({ ok: false, error: "invalid_credentials" });
    expect((await b.call((a) => a.password.signIn({ email: "r@example.com", password: "new password 1" }))).ok).toBe(true);
  });

  test("unknown e-mails get the same answer and no e-mail", async () => {
    const count = sent.length;
    expect(await new Browser(auth).call((a) => a.password.requestReset({ email: "nobody@example.com" }))).toEqual({ ok: true });
    expect(sent.length).toBe(count);
  });

  test("expired links say so", async () => {
    await auth.users.create({ email: "exp@example.com", password: "old password 1" });
    await new Browser(auth).call((a) => a.password.requestReset({ email: "exp@example.com" }));
    const { token } = lastLink();
    await auth[CORE].db.query(`update ${auth[CORE].s}.email_tokens set expires_at = now() - interval '1 minute'`);
    expect(await new Browser(auth).call((a) => a.password.reset({ token, password: "new password 1" }))).toEqual({ ok: false, error: "link_expired" });
  });
});

describe("without verification, with access rules", () => {
  const { auth } = setup({ methods: [password({ verifyEmail: false })], access: allowlist("@team.test") });

  test("allowed e-mails sign up and are signed in at once", async () => {
    const b = new Browser(auth);
    expect(await b.call((a) => a.password.signUp({ email: "a@team.test", password: "long enough pw" }))).toEqual({ ok: true, next: "signed_in" });
    expect((await b.call((a) => a.user(), { method: "GET" }))?.email).toBe("a@team.test");
    expect(await b.call((a) => a.password.signUp({ email: "a@team.test", password: "long enough pw" }))).toEqual({ ok: false, error: "email_taken" });
  });

  test("others cannot sign up or sign in", async () => {
    expect(await new Browser(auth).call((a) => a.password.signUp({ email: "x@other.test", password: "long enough pw" }))).toEqual({ ok: false, error: "signup_closed" });
    await auth.users.create({ email: "old@other.test", password: "long enough pw" });
    expect(await new Browser(auth).call((a) => a.password.signIn({ email: "old@other.test", password: "long enough pw" }))).toEqual({ ok: false, error: "access_denied" });
  });
});

describe("legacy hashes", () => {
  const { auth, sql } = setup({
    methods: [password({ verifyEmail: false, legacyVerify: (hash, pw) => hash === `legacy:${pw}` })],
  });

  test("a legacy hash signs in once and is replaced with argon2id", async () => {
    const user = await auth.users.create({ email: "legacy@example.com" });
    const core = auth[CORE];
    await sql.unsafe(`update ${core.s}.users set password_hash = 'legacy:old secret pw' where id = '${user.id}'`);
    expect((await new Browser(auth).call((a) => a.password.signIn({ email: "legacy@example.com", password: "old secret pw" }))).ok).toBe(true);
    const [row] = await sql.unsafe(`select password_hash from ${core.s}.users where id = '${user.id}'`);
    expect(String(row.password_hash).startsWith("$argon2id$")).toBe(true);
  });
});
