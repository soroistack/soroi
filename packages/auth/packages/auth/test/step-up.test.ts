import { afterEach, describe, expect, test } from "bun:test";
import { CORE, RECENT_MS, google, password } from "../src/index.js";
import { base32Decode } from "../src/crypto.js";
import { totpCode } from "../src/modules/two-factor.js";
import { Browser, jwt, linkFrom, mockFetch, setup } from "./helpers.js";

let restore = () => {};
afterEach(() => restore());

const { auth, sent } = setup({
  twoFactor: true,
  methods: [password(), google("google-client", "google-secret")],
  pages: { signIn: "/login", afterSignIn: "/app", twoFactor: "/login/two-factor" },
});
const codeFor = (secret: string, offset = 0) => totpCode(base32Decode(secret)!, Math.floor(Date.now() / 30_000) + offset);
const PASSWORD = "long enough pw";

async function googleLogin(browser: Browser<typeof auth>, sub: string, email: string) {
  const started = new URL((await browser.get("/auth/google?next=/app/x")).headers.get("location")!);
  restore = mockFetch(() =>
    Response.json({
      id_token: jwt({
        iss: "https://accounts.google.com",
        aud: "google-client",
        exp: Math.floor(Date.now() / 1000) + 600,
        nonce: started.searchParams.get("nonce"),
        sub,
        email,
        email_verified: true,
      }),
      access_token: "x",
    }),
  );
  const response = await browser.get(`/auth/google/callback?code=abc&state=${started.searchParams.get("state")}`);
  restore();
  return response;
}

async function person(email: string, withTwoFactor: boolean) {
  await auth.users.create({ email, password: PASSWORD });
  const b = new Browser(auth);
  await b.call((a) => a.password.signIn({ email, password: PASSWORD }));
  if (!withTwoFactor) return { b, secret: "" };
  const started = await b.call((a) => a.twoFactor.setup());
  if (!started.ok) throw new Error(started.error);
  await b.call((a) => a.twoFactor.enable({ code: codeFor(started.secret, -1) }));
  return { b, secret: started.secret };
}

const session = (b: Browser<typeof auth>) => b.call((a) => a.session(), { method: "GET" });
const makeStale = () => auth[CORE].db.query(`update ${auth[CORE].s}.sessions set reauth_at = now() - interval '1 hour'`);
const isRecent = async (b: Browser<typeof auth>) => Date.now() - (await session(b))!.reauthAt!.getTime() < RECENT_MS;

describe("reauthenticate", () => {
  test("a password renews the window without two-factor", async () => {
    const { b } = await person("plain@example.com", false);
    expect(await isRecent(b)).toBe(true);
    await makeStale();
    expect(await isRecent(b)).toBe(false);
    expect(await b.call((a) => a.account.reauthenticate({ password: "wrong password" }))).toEqual({ ok: false, error: "invalid_credentials" });
    expect(await isRecent(b)).toBe(false);
    expect(await b.call((a) => a.account.reauthenticate({ password: PASSWORD }))).toEqual({ ok: true });
    expect(await isRecent(b)).toBe(true);
  });

  test("with two-factor on only a code renews it", async () => {
    const { b, secret } = await person("totp@example.com", true);
    await makeStale();
    expect(await b.call((a) => a.account.reauthenticate({ password: PASSWORD }))).toEqual({ ok: false, error: "invalid_code" });
    // The password passes the one change it comes with, but opens nothing else.
    expect((await b.call((a) => a.account.changeEmail({ email: "totp2@example.com", password: PASSWORD }))).ok).toBe(true);
    expect(await isRecent(b)).toBe(false);
    expect(await b.call((a) => a.account.reauthenticate({ code: "000000" }))).toEqual({ ok: false, error: "invalid_code" });
    expect(await b.call((a) => a.account.reauthenticate({ code: codeFor(secret) }))).toEqual({ ok: true });
    expect(await isRecent(b)).toBe(true);
  });

  test("codes are limited", async () => {
    const { b } = await person("limit@example.com", true);
    for (let i = 0; i < 12; i++) await b.call((a) => a.account.reauthenticate({ code: "000000" }));
    expect(await b.call((a) => a.account.reauthenticate({ code: "000000" }))).toEqual({ ok: false, error: "rate_limited" });
  });
});

describe("two-factor and sign-in methods", () => {
  test("a Google sign-in owes the second factor too, and has no session before it", async () => {
    const { secret } = await person("g2fa@example.com", true);
    const b = new Browser(auth);
    const response = await googleLogin(b, "g-2fa", "g2fa@example.com");
    expect(response.headers.get("location")).toBe("/login/two-factor");
    expect(await session(b)).toBeNull();
    expect((await b.call((a) => a.twoFactor.verify({ code: codeFor(secret) }))).ok).toBe(true);
    expect((await session(b))?.session).toMatchObject({ method: "google", providerEmail: "g2fa@example.com" });
  });

  test("turning it off needs a code", async () => {
    const { b, secret } = await person("off2fa@example.com", true);
    expect(await b.call((a) => a.twoFactor.disable({ code: "000000" }))).toEqual({ ok: false, error: "invalid_code" });
    expect(await b.call((a) => a.twoFactor.disable({} as never))).toEqual({ ok: false, error: "invalid_code" });
    expect(await b.call((a) => a.twoFactor.status(), { method: "GET" })).toEqual({ enabled: true, recoveryCodesLeft: 10 });
    expect(await b.call((a) => a.twoFactor.disable({ code: codeFor(secret) }))).toEqual({ ok: true });
  });

  test("a password reset does not skip it", async () => {
    await person("reset2fa@example.com", true);
    const b = new Browser(auth);
    await b.call((a) => a.password.requestReset({ email: "reset2fa@example.com" }));
    const { token } = linkFrom(sent.at(-1));
    expect(await b.call((a) => a.password.reset({ token, password: "another long pw" }))).toEqual({ ok: true });
    expect(await b.call((a) => a.password.signIn({ email: "reset2fa@example.com", password: "another long pw" }))).toMatchObject({ next: "two_factor" });
    expect(await session(b)).toBeNull();
  });
});

describe("the provider's e-mail", () => {
  test("is the one of the Google account, not of the user it is linked to", async () => {
    const b = new Browser(auth);
    await googleLogin(b, "g-own", "own@example.com");
    const other = new Browser(auth);
    const user = await auth.users.byEmail("own@example.com");
    await auth[CORE].db.query(
      `insert into ${auth[CORE].s}.accounts (provider, provider_user_id, user_id, email) values ('google', 'g-linked', $1::uuid, 'thief@example.com')`,
      [user!.id],
    );
    await googleLogin(other, "g-linked", "thief@example.com");
    expect(await session(other)).toMatchObject({ user: { email: "own@example.com" }, session: { method: "google", providerEmail: "thief@example.com" } });
  });

  test("is null for a password", async () => {
    const { b } = await person("pw-only@example.com", false);
    expect((await session(b))?.session.providerEmail).toBeNull();
  });
});

describe("account pre-registration", () => {
  const victim = async (email: string) => {
    const attacker = new Browser(auth, undefined, "198.51.100.7");
    await attacker.call((a) => a.password.signUp({ email, password: "the attacker's pw" }));
    return { attacker, link: linkFrom(sent.at(-1)).url };
  };
  const signIn = (email: string) => new Browser(auth).call((a) => a.password.signIn({ email, password: "the attacker's pw" }));
  const open = (b: Browser<typeof auth>, link: string) => b.get(new URL(link).pathname + new URL(link).search);

  test("a link opened in another browser drops the password that was set before", async () => {
    const { link } = await victim("victim1@example.com");
    expect((await open(new Browser(auth), link)).headers.get("location")).toContain("verified=reset");
    expect(await signIn("victim1@example.com")).toEqual({ ok: false, error: "invalid_credentials" });
  });

  test("a resent link from another browser drops it too", async () => {
    await victim("victim2@example.com");
    const owner = new Browser(auth);
    await owner.call((a) => a.password.resendVerification({ email: "victim2@example.com" }));
    await open(owner, linkFrom(sent.at(-1)).url);
    expect(await signIn("victim2@example.com")).toEqual({ ok: false, error: "invalid_credentials" });
  });

  test("the browser that signed up keeps its password, also through a resent link", async () => {
    const { attacker: owner } = await victim("victim3@example.com");
    await owner.call((a) => a.password.resendVerification({ email: "victim3@example.com" }));
    await open(owner, linkFrom(sent.at(-1)).url);
    expect((await session(owner))?.user.email).toBe("victim3@example.com");
    expect((await signIn("victim3@example.com")).ok).toBe(true);
  });
});
