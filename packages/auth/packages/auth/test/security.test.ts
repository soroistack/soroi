import { afterEach, describe, expect, test } from "bun:test";
import { CORE, github, google, password } from "../src/index.js";
import { Browser, jwt, mockFetch, setup } from "./helpers.js";

let restore = () => {};
afterEach(() => restore());

const age = async (auth: { [CORE]: { db: { query: (q: string, p?: unknown[]) => Promise<unknown[]> }; s: string } }, minutes: number) =>
  auth[CORE].db.query(`update ${auth[CORE].s}.sessions set reauth_at = now() - make_interval(mins => $1::int)`, [minutes]);

describe("redirects", () => {
  const { auth } = setup({ methods: [password({ verifyEmail: false })] });

  test("an absolute same-origin next with a // path is refused", async () => {
    await auth.users.create({ email: "r@example.com", password: "long enough pw" });
    const result = await new Browser(auth).call((a) =>
      a.password.signIn({ email: "r@example.com", password: "long enough pw", next: "https://app.example.test//evil.example/x" }),
    );
    expect(result).toEqual({ ok: true, next: "signed_in", redirectTo: "/" });
  });

  test("requireUser in a server function takes next from the page, not the RPC URL", async () => {
    const { pageUrl, createContext } = await import("../src/core.js");
    const page = (headers: Record<string, string>, path = "/_serverFn/abc123") =>
      pageUrl(auth[CORE], createContext(auth[CORE], new Request(`https://app.example.test${path}`, { headers }), () => {}));
    expect(page({ "x-tsr-serverFn": "true", referer: "https://app.example.test/deals?x=1" })).toBe("/deals?x=1");
    expect(page({ "x-tsr-serverFn": "true", referer: "https://evil.example/deals" })).toBeNull();
    expect(page({ "x-tsr-serverFn": "true" })).toBeNull();
    expect(page({}, "/deals?y=2")).toBe("/deals?y=2");
  });
});

describe("state changes need POST from this site", () => {
  const { auth } = setup({ methods: [password({ verifyEmail: false })] });

  test("GET calls to change functions are refused", async () => {
    await auth.users.create({ email: "g@example.com", password: "long enough pw" });
    const b = new Browser(auth);
    expect(await b.call((a) => a.password.signIn({ email: "g@example.com", password: "long enough pw" }), { method: "GET" })).toEqual({
      ok: false,
      error: "forbidden_origin",
    });
    await b.call((a) => a.password.signIn({ email: "g@example.com", password: "long enough pw" }));
    expect(await b.call((a) => a.sessions.revokeOthers(), { method: "GET" })).toEqual({ ok: false, error: "forbidden_origin" });
    expect(await b.call((a) => a.signOut(), { method: "GET" })).toEqual({ ok: false, error: "forbidden_origin" });
    expect(await b.call((a) => a.user(), { method: "GET" })).not.toBeNull();
  });
});

describe("rate limits", () => {
  const { auth } = setup({ methods: [password({ verifyEmail: false })] });

  test("requests without an IP do not share one bucket", async () => {
    for (let i = 0; i < 12; i++) {
      const api = auth.withRequest(new Request("https://app.example.test/", { method: "POST", headers: { origin: "https://app.example.test" } }));
      const result = await api.password.signUp({ email: `noip${i}@example.com`, password: "long enough pw" });
      expect(result.ok).toBe(true);
    }
  });

  test("the owner can still sign in while someone guesses, until 10 failures", async () => {
    await auth.users.create({ email: "owner@example.com", password: "long enough pw" });
    for (let i = 0; i < 9; i++) {
      await new Browser(auth, undefined, `198.51.100.${i}`).call((a) => a.password.signIn({ email: "owner@example.com", password: "wrong one" }));
    }
    expect((await new Browser(auth).call((a) => a.password.signIn({ email: "owner@example.com", password: "long enough pw" }))).ok).toBe(true);
    await new Browser(auth).call((a) => a.password.signIn({ email: "owner@example.com", password: "wrong one" }));
    expect(await new Browser(auth).call((a) => a.password.signIn({ email: "owner@example.com", password: "long enough pw" }))).toEqual({
      ok: false,
      error: "rate_limited",
    });
  });
});

describe("reset links", () => {
  const { auth, sent } = setup({ pages: { resetPassword: "/reset" } });

  test("a new reset request does not cancel the older link", async () => {
    await auth.users.create({ email: "two@example.com", password: "long enough pw" });
    await new Browser(auth).call((a) => a.password.requestReset({ email: "two@example.com" }));
    const first = new URL(sent.at(-1)!.text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
    await new Browser(auth).call((a) => a.password.requestReset({ email: "two@example.com" }));
    expect(await new Browser(auth).call((a) => a.password.reset({ token: first, password: "brand new pw 1" }))).toEqual({ ok: true });
  });
});

describe("sensitive changes need a recent sign-in", () => {
  const { auth } = setup({
    methods: [password({ verifyEmail: false }), google("g", "s")],
    tokens: true,
    twoFactor: true,
  });

  test("token creation, e-mail change and 2FA setup after 15 minutes need the password", async () => {
    await auth.users.create({ email: "old-session@example.com", password: "long enough pw" });
    const b = new Browser(auth);
    await b.call((a) => a.password.signIn({ email: "old-session@example.com", password: "long enough pw" }));
    expect((await b.call((a) => a.tokens.create({ name: "fresh" }))).ok).toBe(true);
    await age(auth, 20);
    expect(await b.call((a) => a.tokens.create({ name: "stale" }))).toEqual({ ok: false, error: "reauth_required" });
    expect(await b.call((a) => a.account.changeEmail({ email: "new-addr@example.com" }))).toEqual({ ok: false, error: "reauth_required" });
    expect(await b.call((a) => a.twoFactor.setup())).toEqual({ ok: false, error: "reauth_required" });
    expect(await b.call((a) => a.tokens.create({ name: "stale", password: "wrong" }))).toEqual({ ok: false, error: "invalid_credentials" });
    expect((await b.call((a) => a.tokens.create({ name: "stale", password: "long enough pw" }))).ok).toBe(true);
    expect((await b.call((a) => a.twoFactor.setup())).ok).toBe(true);
    await age(auth, 20);
    expect(await b.call((a) => a.account.reauthenticate({ password: "long enough pw" }))).toEqual({ ok: true });
    expect((await b.call((a) => a.account.changeEmail({ email: "new-addr@example.com" }))).ok).toBe(true);
  });

  test("linking a provider with an old session is refused", async () => {
    await auth.users.create({ email: "linker@example.com", password: "long enough pw" });
    const b = new Browser(auth);
    await b.call((a) => a.password.signIn({ email: "linker@example.com", password: "long enough pw" }));
    await age(auth, 20);
    const started = await b.get("/auth/google?link=1&next=/settings");
    const authorize = new URL(started.headers.get("location")!);
    restore = mockFetch(async () =>
      Response.json({
        id_token: jwt({ iss: "https://accounts.google.com", aud: "g", exp: Date.now() / 1000 + 600, nonce: authorize.searchParams.get("nonce"), sub: "x", email: "linker@example.com", email_verified: true }),
      }),
    );
    const done = await b.get(`/auth/google/callback?code=c&state=${authorize.searchParams.get("state")}`);
    expect(done.headers.get("location")).toBe("https://app.example.test/settings?error=reauth_required");
  });
});

describe("API tokens stay in their lane", () => {
  const { auth } = setup({ tokens: true, workspaces: { roles: ["owner", "admin", "member"] }, methods: [password({ verifyEmail: false })] });

  test("a token cannot change workspaces, reach other workspaces, or manage tokens", async () => {
    await auth.users.create({ email: "lane@example.com", password: "long enough pw" });
    const b = new Browser(auth);
    await b.call((a) => a.password.signIn({ email: "lane@example.com", password: "long enough pw" }));
    const a1 = await b.call((a) => a.workspaces.create({ name: "A" }));
    const b1 = await b.call((a) => a.workspaces.create({ name: "B" }));
    if (!a1.ok || !b1.ok) throw new Error("setup");
    const created = await b.call((a) => a.tokens.create({ name: "ci", workspaceId: a1.workspace.id }));
    if (!created.ok) throw new Error(created.error);
    const api = (method = "POST") =>
      auth.withRequest(new Request("https://app.example.test/api", { method, headers: { authorization: `Bearer ${created.token}` } }));

    expect((await api("GET").workspaces.requireMember()).workspace.id).toBe(a1.workspace.id);
    await expect(api("GET").workspaces.requireMember({ workspaceId: b1.workspace.id })).rejects.toThrow("not_found");
    expect((await api("GET").workspaces.list()).map((m) => m.workspace.name)).toEqual(["A"]);
    expect(await api().workspaces.invite({ email: "evil@example.com", role: "admin" })).toEqual({ ok: false, error: "forbidden" });
    expect(await api().workspaces.delete({ workspaceId: b1.workspace.id })).toEqual({ ok: false, error: "forbidden" });
    expect(await api().workspaces.rename({ name: "pwned" })).toEqual({ ok: false, error: "forbidden" });
    expect(await api().tokens.revoke({ id: "0000000000000000" })).toEqual({ ok: false, error: "forbidden" });
    await expect(api("GET").tokens.list()).rejects.toThrow("forbidden");
    await expect(api("GET").sessions.list()).rejects.toThrow("forbidden");
  });

  test("a password reset ends API tokens", async () => {
    const user = await auth.users.byEmail("lane@example.com");
    await auth.users.setPassword(user!.id, "another long pw");
    const [row] = await auth[CORE].db.query<{ n: number }>(`select count(*)::int as n from ${auth[CORE].s}.api_tokens`);
    expect(row!.n).toBe(0);
  });
});

describe("claiming an unverified account through OAuth", () => {
  const { auth } = setup({
    methods: [password({ verifyEmail: false }), google("g", "s"), github("gh", "ghs")],
    tokens: true,
  });

  test("removes the pre-registered attacker's linked accounts and tokens", async () => {
    const attacker = new Browser(auth);
    await attacker.call((a) => a.password.signUp({ email: "claim@example.com", password: "attacker password" }));
    expect((await attacker.call((a) => a.tokens.create({ name: "backdoor" }))).ok).toBe(true);
    // Linking needs a verified e-mail, so the attacker cannot add GitHub.
    const linkStart = await attacker.get("/auth/github?link=1&next=/settings");
    const linkAuthorize = new URL(linkStart.headers.get("location")!);
    restore = mockFetch(async (url) => {
      if (url.hostname === "github.com") return Response.json({ access_token: "t" });
      if (url.pathname === "/user") return Response.json({ id: 666, login: "evil", name: null, avatar_url: null });
      return Response.json([{ email: "evil@example.com", primary: true, verified: true }]);
    });
    const linked = await attacker.get(`/auth/github/callback?code=c&state=${linkAuthorize.searchParams.get("state")}`);
    restore();
    expect(linked.headers.get("location")).toBe("https://app.example.test/settings?error=email_not_verified");

    const victim = new Browser(auth);
    const start = await victim.get("/auth/google");
    const authorize = new URL(start.headers.get("location")!);
    restore = mockFetch(async () =>
      Response.json({
        id_token: jwt({ iss: "https://accounts.google.com", aud: "g", exp: Date.now() / 1000 + 600, nonce: authorize.searchParams.get("nonce"), sub: "victim-google", email: "claim@example.com", email_verified: true }),
      }),
    );
    await victim.get(`/auth/google/callback?code=c&state=${authorize.searchParams.get("state")}`);
    restore();
    const core = auth[CORE];
    const [counts] = await core.db.query<{ tokens: number; accounts: number }>(
      `select (select count(*)::int from ${core.s}.api_tokens) as tokens, (select count(*)::int from ${core.s}.accounts where provider = 'github') as accounts`,
    );
    expect(counts).toEqual({ tokens: 0, accounts: 0 });
    expect(await attacker.call((a) => a.user(), { method: "GET" })).toBeNull();
  });

  test("doctor warns about verifyEmail off with OAuth", async () => {
    const checks = await auth.doctor();
    expect(checks.some((c) => c.level === "warn" && c.message.startsWith("verifyEmail is off"))).toBe(true);
  });
});

describe("two-factor guessing", () => {
  test("is limited per user across new challenges", async () => {
    const { auth } = setup({ twoFactor: true, methods: [password({ verifyEmail: false })] });
    await auth.users.create({ email: "guess@example.com", password: "long enough pw" });
    const owner = new Browser(auth);
    await owner.call((a) => a.password.signIn({ email: "guess@example.com", password: "long enough pw" }));
    const s = await owner.call((a) => a.twoFactor.setup());
    if (!s.ok) throw new Error(s.error);
    const { totpCode } = await import("../src/modules/two-factor.js");
    const { base32Decode } = await import("../src/crypto.js");
    await owner.call((a) => a.twoFactor.enable({ code: totpCode(base32Decode(s.secret), Math.floor(Date.now() / 30000)) }));
    let last: unknown;
    for (let i = 0; i < 4; i++) {
      const b = new Browser(auth, undefined, `192.0.2.${i}`);
      await b.call((a) => a.password.signIn({ email: "guess@example.com", password: "long enough pw" }));
      for (let j = 0; j < 3; j++) last = await b.call((a) => a.twoFactor.verify({ code: "000000" }));
    }
    expect(last).toEqual({ ok: false, error: "rate_limited" });
  });

  test("recovery codes are stored as an HMAC with the app secret, not a plain hash", async () => {
    const { auth } = setup({ twoFactor: true, methods: [password({ verifyEmail: false })] });
    await auth.users.create({ email: "keyed@example.com", password: "long enough pw" });
    const b = new Browser(auth);
    await b.call((a) => a.password.signIn({ email: "keyed@example.com", password: "long enough pw" }));
    const s = await b.call((a) => a.twoFactor.setup());
    if (!s.ok) throw new Error(s.error);
    const { totpCode } = await import("../src/modules/two-factor.js");
    const { base32Decode, sha256 } = await import("../src/crypto.js");
    const enabled = await b.call((a) => a.twoFactor.enable({ code: totpCode(base32Decode(s.secret), Math.floor(Date.now() / 30000)) }));
    if (!enabled.ok) throw new Error(enabled.error);
    const user = (await auth.users.byEmail("keyed@example.com"))!;
    const ids = (await auth[CORE].db.query<{ id: string }>(`select id from ${auth[CORE].s}.recovery_codes`)).map((r) => r.id);
    const plain = enabled.recoveryCodes.map((code) => sha256(`${user.id}:${code.replace("-", "")}`));
    expect(ids).toHaveLength(10);
    expect(ids.some((id) => plain.includes(id))).toBe(false);
  });
});
