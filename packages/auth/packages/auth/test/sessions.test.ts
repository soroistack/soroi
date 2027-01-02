import { describe, expect, test } from "bun:test";
import { CORE, createAuth, bunSql, password } from "../src/index.js";
import { signInAs } from "../src/testing.js";
import { Browser, DATABASE_URL, setup } from "./helpers.js";

describe("sessions", () => {
  const { auth } = setup({ pages: { afterSignOut: "/bye" } });

  test("cookies are __Host-, HttpOnly, Secure and SameSite=Lax on https", async () => {
    await auth.users.create({ email: "c@example.com", password: "long enough pw" });
    const api = auth.withRequest(new Browser(auth).request("/", { method: "POST" }));
    await api.password.signIn({ email: "c@example.com", password: "long enough pw" });
    const cookie = api.headers.getSetCookie()[0]!;
    expect(cookie).toMatch(/^__Host-auth_session=[\w-]{43}; Path=\/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax$/);
  });

  test("only a hash of the token is stored", async () => {
    const { user, cookie } = await signInAs(auth, "hash@example.com");
    const token = decodeURIComponent(cookie.split("=")[1]!);
    const rows = await auth[CORE].db.query<{ id: string }>(`select id from ${auth[CORE].s}.sessions where user_id = $1::uuid`, [user.id]);
    expect(rows[0]!.id).not.toBe(token);
    expect(rows[0]!.id).toHaveLength(64);
  });

  test("sign-out deletes the session and needs the same origin", async () => {
    const session = await signInAs(auth, "out@example.com");
    const evil = await auth.handler(session.request("/auth/sign-out", { method: "POST", headers: { origin: "https://evil.example" } }));
    expect(evil.status).toBe(403);
    expect(await auth.withRequest(session.request()).user()).not.toBeNull();
    const response = await auth.handler(session.request("/auth/sign-out", { method: "POST" }));
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/bye");
    expect(response.headers.getSetCookie()[0]).toContain("Max-Age=0");
    expect(await auth.withRequest(session.request()).user()).toBeNull();
  });

  test("a forged or old cookie is cleared", async () => {
    const api = auth.withRequest(new Request("https://app.example.test/", { headers: { cookie: "__Host-auth_session=forged" } }));
    expect(await api.user()).toBeNull();
    expect(api.headers.getSetCookie()[0]).toContain("Max-Age=0");
  });

  const expiry = async (userId: string) =>
    (
      await auth[CORE].db.query<{ days: number; seen: number }>(
        `select extract(epoch from expires_at - now()) / 86400 as days, extract(epoch from now() - last_seen_at) as seen
         from ${auth[CORE].s}.sessions where user_id = $1::uuid`,
        [userId],
      )
    ).map((row) => ({ days: Number(row.days), seen: Number(row.seen) }))[0]!;

  test("sessions last 365 days and a near expiry gets a full new period", async () => {
    const session = await signInAs(auth, "slide@example.com");
    expect((await expiry(session.user.id)).days).toBeGreaterThan(364.9);
    await auth[CORE].db.query(`update ${auth[CORE].s}.sessions set expires_at = now() + interval '2 days' where user_id = $1::uuid`, [session.user.id]);
    const api = auth.withRequest(session.request());
    expect(await api.user()).not.toBeNull();
    expect(api.headers.getSetCookie()[0]).toContain("Max-Age=31536000");
    expect((await expiry(session.user.id)).days).toBeGreaterThan(364.9);
  });

  test("a session used on a new day is renewed, and at most once a day", async () => {
    const session = await signInAs(auth, "daily@example.com");
    const fresh = auth.withRequest(session.request());
    expect(await fresh.user()).not.toBeNull();
    expect(fresh.headers.getSetCookie()).toEqual([]);

    await auth[CORE].db.query(
      `update ${auth[CORE].s}.sessions set expires_at = now() + interval '364 days' - interval '1 minute',
       last_seen_at = now() - interval '1 day' where user_id = $1::uuid`,
      [session.user.id],
    );
    const nextDay = auth.withRequest(session.request());
    expect(await nextDay.user()).not.toBeNull();
    expect(nextDay.headers.getSetCookie()[0]).toContain("Max-Age=31536000");
    const after = await expiry(session.user.id);
    expect(after.days).toBeGreaterThan(364.9);
    expect(after.seen).toBeLessThan(5);

    const again = auth.withRequest(session.request());
    expect(await again.user()).not.toBeNull();
    expect(again.headers.getSetCookie()).toEqual([]);
  });

  test("session.days is capped at the 400 days that browsers allow", async () => {
    const long = setup({ session: { days: 1000 } }).auth;
    const api = long.withRequest(new Browser(long).request("/", { method: "POST" }));
    await long.users.create({ email: "long@example.com", password: "long enough pw" });
    await api.password.signIn({ email: "long@example.com", password: "long enough pw" });
    expect(api.headers.getSetCookie()[0]).toContain(`Max-Age=${400 * 86400}`);
  });

  test("expired sessions do not count", async () => {
    const session = await signInAs(auth, "expired@example.com");
    await auth[CORE].db.query(`update ${auth[CORE].s}.sessions set expires_at = now() - interval '1 second' where user_id = $1::uuid`, [session.user.id]);
    expect(await auth.withRequest(session.request()).user()).toBeNull();
  });

  test("list, revoke one, revoke others", async () => {
    await auth.users.create({ email: "multi@example.com", password: "long enough pw" });
    const devices = [new Browser(auth), new Browser(auth), new Browser(auth)];
    for (const device of devices) await device.call((a) => a.password.signIn({ email: "multi@example.com", password: "long enough pw" }));
    const list = await devices[0]!.call((a) => a.sessions.list(), { method: "GET" });
    expect(list).toHaveLength(3);
    expect(list.filter((s) => s.current)).toHaveLength(1);
    const other = list.find((s) => !s.current)!;
    expect(await devices[0]!.call((a) => a.sessions.revoke({ id: other.id }))).toEqual({ ok: true });
    expect(await devices[0]!.call((a) => a.sessions.list(), { method: "GET" })).toHaveLength(2);
    expect(await devices[0]!.call((a) => a.sessions.revokeOthers())).toEqual({ ok: true });
    expect(await devices[0]!.call((a) => a.sessions.list(), { method: "GET" })).toHaveLength(1);
    expect(await devices[1]!.call((a) => a.user(), { method: "GET" })).toBeNull();
    expect(await devices[2]!.call((a) => a.user(), { method: "GET" })).toBeNull();
  });

  test("requireUser throws not_signed_in without an adapter", async () => {
    await expect(auth.withRequest(new Request("https://app.example.test/x")).requireUser()).rejects.toThrow("not_signed_in");
  });

  test("unknown routes are 404", async () => {
    for (const path of ["/auth/nope", "/auth/google/extra/x", "/other", "/auth/verify/x"]) {
      expect((await auth.handler(new Request(`https://app.example.test${path}`))).status).toBe(404);
    }
  });
});

describe("account changes", () => {
  const { auth, sent, lastLink } = setup();

  test("change password needs the current one and signs out other sessions", async () => {
    await auth.users.create({ email: "cp@example.com", password: "first password" });
    const [a, b] = [new Browser(auth), new Browser(auth)];
    await a.call((x) => x.password.signIn({ email: "cp@example.com", password: "first password" }));
    await b.call((x) => x.password.signIn({ email: "cp@example.com", password: "first password" }));
    expect(await a.call((x) => x.account.changePassword({ current: "wrong", next: "second password" }))).toEqual({ ok: false, error: "invalid_credentials" });
    expect(await a.call((x) => x.account.changePassword({ current: "first password", next: "second password" }))).toEqual({ ok: true });
    expect(await a.call((x) => x.user(), { method: "GET" })).not.toBeNull();
    expect(await b.call((x) => x.user(), { method: "GET" })).toBeNull();
    expect(sent.at(-1)?.subject).toContain("password changed");
  });

  test("change e-mail confirms through the new address and tells the old one", async () => {
    await auth.users.create({ email: "old@example.com", password: "first password" });
    const a = new Browser(auth);
    await a.call((x) => x.password.signIn({ email: "old@example.com", password: "first password" }));
    expect(await a.call((x) => x.account.changeEmail({ email: "new@example.com", password: "first password" }))).toEqual({ ok: true });
    expect(sent.at(-1)?.to).toBe("new@example.com");
    const { url } = lastLink();
    await a.get(new URL(url).pathname + new URL(url).search);
    expect((await a.call((x) => x.user(), { method: "GET" }))?.email).toBe("new@example.com");
    expect(sent.at(-1)?.to).toBe("old@example.com");
    expect(sent.at(-1)?.text).toContain("new@example.com");
  });

  test("delete account removes the user and signs out", async () => {
    await auth.users.create({ email: "del@example.com", password: "first password" });
    const a = new Browser(auth);
    await a.call((x) => x.password.signIn({ email: "del@example.com", password: "first password" }));
    expect(await a.call((x) => x.account.delete({ password: "nope" }))).toEqual({ ok: false, error: "invalid_credentials" });
    expect(await a.call((x) => x.account.delete({ password: "first password" }))).toEqual({ ok: true });
    expect(await auth.users.byEmail("del@example.com")).toBeNull();
    expect(await a.call((x) => x.user(), { method: "GET" })).toBeNull();
  });
});

describe("dev login", () => {
  test("works on local hosts only, and never in production", async () => {
    const local = setup({ url: "http://app.localhost:3000", devLogin: "me@example.com" }).auth;
    const response = await local.handler(new Request("http://app.localhost:3000/auth/dev?next=/admin"));
    expect(response.headers.get("location")).toBe("/admin");
    expect(response.headers.getSetCookie()[0]).toStartWith("auth_session=");

    const publicHost = setup({ url: "https://app.example.com", devLogin: "me@example.com" }).auth;
    expect((await publicHost.handler(new Request("https://app.example.com/auth/dev"))).status).toBe(404);

    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      expect((await local.handler(new Request("http://app.localhost:3000/auth/dev"))).status).toBe(404);
    } finally {
      process.env.NODE_ENV = previous;
    }
  });
});

test("migrations run once and are safe to run in parallel", async () => {
  const sql = new Bun.SQL(DATABASE_URL);
  const schema = `t_mig_${Date.now()}`;
  try {
    const make = () => createAuth({ url: "https://a.test", secret: "x".repeat(32), db: bunSql(sql), schema, methods: [password()], migrate: "manual" });
    const results = await Promise.all([make().migrate(), make().migrate(), make().migrate()]);
    expect(results.flat()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(await make().migrate()).toEqual([]);
    const checks = await make().doctor();
    expect(checks.find((c) => c.message.startsWith("database"))?.level).toBe("ok");
  } finally {
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
  }
});
