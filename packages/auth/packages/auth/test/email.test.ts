import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { CORE, bunSql, consoleEmail, createAuth, password, resend } from "../src/index.js";
import { Browser, DATABASE_URL, mockFetch, setup } from "./helpers.js";

const nodeEnv = process.env.NODE_ENV;
let restore = () => {};
afterEach(() => {
  process.env.NODE_ENV = nodeEnv;
  restore();
});

const config = {
  url: "https://app.example.test",
  secret: "x".repeat(32),
  db: bunSql(new Bun.SQL(DATABASE_URL)),
  methods: [password()],
};

describe("e-mail in production", () => {
  test("console e-mail is refused", () => {
    process.env.NODE_ENV = "production";
    expect(() => createAuth({ ...config, email: { from: "a@b.co", send: consoleEmail() } })).toThrow("consoleEmail");
  });

  test("console e-mail works outside production", () => {
    expect(() => createAuth({ ...config, email: { from: "a@b.co", send: consoleEmail() } })).not.toThrow();
  });

  test("no e-mail config starts with the e-mail flows off and prints nothing", async () => {
    process.env.NODE_ENV = "production";
    const { auth } = setup({ email: undefined });
    await auth.users.create({ email: "quiet@example.com", password: "long enough pw" });
    const info = spyOn(console, "info").mockImplementation(() => {});
    const result = await new Browser(auth).call((a) => a.password.requestReset({ email: "quiet@example.com" }));
    expect(result).toEqual({ ok: false, error: "email_unavailable" });
    expect(info).not.toHaveBeenCalled();
    info.mockRestore();
  });
});

describe("email: false", () => {
  const { auth, sent } = setup({ email: false as const, workspaces: { roles: ["owner", "admin", "member"] as const } });

  test("flows that need a link answer email_unavailable and store no link", async () => {
    const off = { ok: false, error: "email_unavailable" } as const;
    await auth.users.create({ email: "off@example.com", password: "long enough pw" });
    const b = new Browser(auth);
    expect(await b.call((a) => a.password.signUp({ email: "new@example.com", password: "long enough pw" }))).toEqual(off);
    expect(await auth.users.byEmail("new@example.com")).toBeNull();
    expect(await b.call((a) => a.password.requestReset({ email: "off@example.com" }))).toEqual(off);
    expect(await b.call((a) => a.password.resendVerification({ email: "off@example.com" }))).toEqual(off);
    await b.call((a) => a.password.signIn({ email: "off@example.com", password: "long enough pw" }));
    expect(await b.call((a) => a.account.changeEmail({ email: "other@example.com" }))).toEqual(off);
    await b.call((a) => a.workspaces.create({ name: "Acme" }));
    expect(await b.call((a) => a.workspaces.invite({ email: "x@example.com", role: "member" }))).toEqual(off);
    const rows = await auth[CORE].db.query(`select 1 from ${auth[CORE].s}.email_tokens`);
    expect(rows).toEqual([]);
    expect(sent).toEqual([]);
  });

  test("signing in and changing the password while signed in still work", async () => {
    await auth.users.create({ email: "change@example.com", password: "long enough pw" });
    const b = new Browser(auth);
    expect((await b.call((a) => a.password.signIn({ email: "change@example.com", password: "long enough pw" }))).ok).toBe(true);
    expect(await b.call((a) => a.account.changePassword({ current: "long enough pw", next: "another long pw" }))).toEqual({ ok: true });
    expect((await new Browser(auth).call((a) => a.password.signIn({ email: "change@example.com", password: "another long pw" }))).ok).toBe(true);
  });
});

test("with Resend, sign-up, reset, e-mail change and the password notice go out", async () => {
  const mails: { to: string; subject: string; text: string }[] = [];
  restore = mockFetch((url, init) => {
    expect(url.toString()).toBe("https://api.resend.com/emails");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer re_test");
    mails.push(JSON.parse(String(init.body)));
    return Response.json({ id: "1" });
  });
  process.env.NODE_ENV = "production";
  const { auth } = setup({ email: { from: "Test <no-reply@example.test>", send: resend("re_test") }, ip: () => "203.0.113.9" });
  const b = new Browser(auth);
  expect(await b.call((a) => a.password.signUp({ email: "mail@example.com", password: "long enough pw" }))).toEqual({ ok: true, next: "verify_email" });
  const link = new URL(mails[0]!.text.match(/https:\S+/)![0]);
  await b.get(link.pathname + link.search);
  expect(await b.call((a) => a.account.changeEmail({ email: "next@example.com", password: "long enough pw" }))).toEqual({ ok: true });
  expect(await b.call((a) => a.account.changePassword({ current: "long enough pw", next: "another long pw" }))).toEqual({ ok: true });
  expect(await b.call((a) => a.password.requestReset({ email: "mail@example.com" }))).toEqual({ ok: true });
  await auth.settled();
  expect(mails.map((mail) => mail.subject.split(" ")[0])).toEqual(["Confirm", "Confirm", "Your", "Reset"]);
});
