import { afterEach, describe, expect, test } from "bun:test";
import { CORE, google, password } from "../src/index.js";
import { Browser, jwt, linkFrom, mockFetch, setup } from "./helpers.js";

let restore = () => {};
afterEach(() => restore());

const { auth, sent } = setup({
  rateLimit: false as const,
  methods: [password(), google("google-client", "google-secret")],
  workspaces: { roles: ["owner", "admin", "member"] as const },
  pages: { signIn: "/login", afterSignIn: "/app" },
});
type B = Browser<typeof auth>;
const PASSWORD = "long enough pw";
const { db, s } = auth[CORE];

const signIn = async (email: string) => {
  const b = new Browser(auth);
  return { b, result: await b.call((a) => a.password.signIn({ email, password: PASSWORD })) };
};
const person = async (email: string) => {
  const user = await auth.users.create({ email, password: PASSWORD });
  return { user, b: (await signIn(email)).b };
};
const open = (b: B, link: string) => b.get(new URL(link).pathname + new URL(link).search);
const lastTo = (to: string) => sent.filter((mail) => mail.to === to).at(-1);
const emails = (b: B) => b.call((a) => a.account.emails(), { method: "GET" });
const askFor = async (b: B, email: string) => {
  expect(await b.call((a) => a.account.addEmail({ email, password: PASSWORD, next: "/profile" }))).toEqual({ ok: true });
  return linkFrom(lastTo(email)).url;
};
const addTo = async (b: B, email: string) => open(b, await askFor(b, email));

async function googleLogin(b: B, sub: string, email: string, query = "next=/app") {
  const started = new URL((await b.get(`/auth/google?${query}`)).headers.get("location")!);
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
  const response = await b.get(`/auth/google/callback?code=abc&state=${started.searchParams.get("state")}`);
  restore();
  return response.headers.get("location")!;
}

describe("adding an e-mail", () => {
  test("it counts only after its owner opens the link while signed in", async () => {
    const { b, user } = await person("ann@home.test");
    const link = await askFor(b, "ann@work.test");
    expect(await emails(b)).toEqual({ main: "ann@home.test", extra: [], pending: "ann@work.test" });
    expect((await signIn("ann@work.test")).result).toEqual({ ok: false, error: "invalid_credentials" });

    expect((await open(new Browser(auth), link)).headers.get("location")).toContain("/login?next=");
    const { b: stranger } = await person("stranger@home.test");
    expect((await open(stranger, link)).headers.get("location")).toContain("/profile?error=forbidden");
    expect((await emails(b)).extra).toEqual([]);

    expect((await open(b, link)).headers.get("location")).toBe("/profile");
    expect(await emails(b)).toEqual({ main: "ann@home.test", extra: ["ann@work.test"], pending: null });
    expect(lastTo("ann@home.test")?.text).toContain("ann@work.test");
    const again = await signIn(" Ann@Work.test ");
    expect(again.result.ok).toBe(true);
    expect(await again.b.call((a) => a.user(), { method: "GET" })).toMatchObject({ id: user.id, email: "ann@home.test" });
  });

  test("every change needs the password or a recent sign-in", async () => {
    const { b } = await person("stale@home.test");
    await addTo(b, "stale@work.test");
    await db.query(`update ${s}.sessions set reauth_at = now() - interval '1 hour'`);
    const stale = { ok: false, error: "reauth_required" } as const;
    expect(await b.call((a) => a.account.addEmail({ email: "stale@other.test" }))).toEqual(stale);
    expect(await b.call((a) => a.account.makeMainEmail({ email: "stale@work.test" }))).toEqual(stale);
    expect(await b.call((a) => a.account.removeEmail({ email: "stale@work.test" }))).toEqual(stale);
    expect(await b.call((a) => a.account.removeEmail({ email: "stale@work.test", password: "wrong password" }))).toEqual({
      ok: false,
      error: "invalid_credentials",
    });
    expect(await emails(b)).toEqual({ main: "stale@home.test", extra: ["stale@work.test"], pending: null });
  });

  test("an e-mail with its own account is never merged", async () => {
    const { b } = await person("two@home.test");
    await person("two@work.test");
    const taken = { ok: false, error: "email_taken" } as const;
    expect(await b.call((a) => a.account.addEmail({ email: "two@work.test" }))).toEqual(taken);

    const link = await askFor(b, "late@work.test");
    const { user: late } = await person("late@work.test");
    expect((await open(b, link)).headers.get("location")).toContain("/profile?error=email_taken");
    expect((await emails(b)).extra).toEqual([]);
    expect((await auth.users.byEmail("late@work.test"))?.id).toBe(late.id);
  });

  test("a sign-up that nobody confirmed does not keep the address from its owner", async () => {
    const { b, user } = await person("own@home.test");
    const stranger = new Browser(auth);
    await stranger.call((a) => a.password.signUp({ email: "own@work.test", password: "a stranger's pw" }));
    const planted = linkFrom(lastTo("own@work.test")).url;
    await addTo(b, "own@work.test");
    expect((await emails(b)).extra).toEqual(["own@work.test"]);
    expect((await auth.users.byEmail("own@work.test"))?.id).toBe(user.id);
    expect((await open(stranger, planted)).headers.get("location")).toContain("error=invalid_token");
    expect(await stranger.call((a) => a.password.signIn({ email: "own@work.test", password: "a stranger's pw" }))).toEqual({
      ok: false,
      error: "invalid_credentials",
    });

    const { b: other } = await person("own2@home.test");
    const link = await askFor(other, "own2@work.test");
    const late = new Browser(auth);
    await late.call((a) => a.password.signUp({ email: "own2@work.test", password: PASSWORD }));
    await open(late, linkFrom(lastTo("own2@work.test")).url);
    expect((await open(other, link)).headers.get("location")).toContain("/profile?error=email_taken");
  });

  test("an extra e-mail cannot start a second account or join another one", async () => {
    const { b, user } = await person("one@home.test");
    await addTo(b, "one@work.test");
    const { b: other } = await person("other@home.test");
    expect(await other.call((a) => a.account.addEmail({ email: "one@work.test" }))).toEqual({ ok: false, error: "email_taken" });
    await new Browser(auth).call((a) => a.password.signUp({ email: "one@work.test", password: PASSWORD }));
    expect(lastTo("one@work.test")?.subject).toContain("already have");
    await expect(auth.users.create({ email: "one@work.test" })).rejects.toThrow("email_taken");
    expect((await auth.users.byEmail("one@work.test"))?.id).toBe(user.id);
  });

  test("two people who confirm the same address at once get it once", async () => {
    const people = [await person("race1@home.test"), await person("race2@home.test")];
    const links: string[] = [];
    for (const { b } of people) links.push(await askFor(b, "race@work.test"));
    await Promise.all(people.map(({ b }, i) => open(b, links[i]!)));
    const extras = await Promise.all(people.map(async ({ b }) => (await emails(b)).extra));
    expect(extras.flat()).toEqual(["race@work.test"]);
  });
});

describe("the main e-mail", () => {
  test("cannot be removed, and the old one gets a notice when another takes its place", async () => {
    const { b } = await person("main@home.test");
    await addTo(b, "main@work.test");
    expect(await b.call((a) => a.account.removeEmail({ email: "main@home.test" }))).toEqual({ ok: false, error: "main_email" });
    expect(await b.call((a) => a.account.makeMainEmail({ email: "nobody@work.test" }))).toEqual({ ok: false, error: "not_found" });
    expect(await b.call((a) => a.account.makeMainEmail({ email: "main@work.test" }))).toEqual({ ok: true });
    expect(await emails(b)).toEqual({ main: "main@work.test", extra: ["main@home.test"], pending: null });
    expect(lastTo("main@home.test")?.text).toContain("main@work.test");
    expect(await b.call((a) => a.account.removeEmail({ email: "main@work.test" }))).toEqual({ ok: false, error: "main_email" });
  });

  test("a reset link goes only to the main e-mail, and stops when that e-mail is replaced", async () => {
    const { b } = await person("reset@home.test");
    await addTo(b, "reset@work.test");
    const before = sent.length;
    await new Browser(auth).call((a) => a.password.requestReset({ email: "reset@work.test" }));
    expect(sent.slice(before).map((mail) => mail.to)).toEqual(["reset@home.test"]);
    const { token } = linkFrom(lastTo("reset@home.test"));
    await b.call((a) => a.account.makeMainEmail({ email: "reset@work.test" }));
    expect(await new Browser(auth).call((a) => a.password.reset({ token, password: "another long pw" }))).toEqual({ ok: false, error: "invalid_token" });

    await new Browser(auth).call((a) => a.password.requestReset({ email: "reset@home.test" }));
    const fresh = linkFrom(lastTo("reset@work.test")).token;
    expect(await new Browser(auth).call((a) => a.password.reset({ token: fresh, password: "another long pw" }))).toEqual({ ok: true });
  });

  test("Google with an extra e-mail makes no account and does not sign in until the owner connects it", async () => {
    const { b, user } = await person("goo@home.test");
    await addTo(b, "goo@work.test");
    const visitor = new Browser(auth);
    expect(await googleLogin(visitor, "g-work", "goo@work.test")).toContain("/login?error=email_taken");
    expect(await visitor.call((a) => a.user(), { method: "GET" })).toBeNull();

    expect(await googleLogin(b, "g-work", "goo@work.test", "link=1&next=/security")).toBe("/security");
    expect(await googleLogin(visitor, "g-work", "goo@work.test")).toBe("/app");
    expect((await visitor.call((a) => a.user(), { method: "GET" }))?.id).toBe(user.id);
    expect(await googleLogin(new Browser(auth), "g-home", "goo@home.test")).toBe("/app");
  });
});

describe("removing an e-mail", () => {
  test("ends every way in through it and tells the address", async () => {
    const { b } = await person("gone@home.test");
    await addTo(b, "gone@work.test");
    await googleLogin(b, "g-gone", "Gone@work.test", "link=1&next=/security");
    const viaGoogle = new Browser(auth);
    await googleLogin(viaGoogle, "g-gone", "Gone@work.test");
    const codeStep = () => db.query(`select 1 from ${s}.challenges where provider_email = 'gone@work.test'`);
    await db.query(
      `insert into ${s}.challenges (id, user_id, method, next, expires_at, provider_email)
       select 'gone', id, 'google', '/app', now() + interval '10 minutes', 'gone@work.test' from ${s}.users where email = 'gone@home.test'`,
    );
    expect(await codeStep()).toHaveLength(1);
    expect(await b.call((a) => a.account.removeEmail({ email: "gone@work.test", password: PASSWORD }))).toEqual({ ok: true });
    expect(await codeStep()).toEqual([]);
    expect(lastTo("gone@work.test")?.subject).toContain("removed");
    expect(await viaGoogle.call((a) => a.user(), { method: "GET" })).toBeNull();
    expect((await b.call((a) => a.account.linked(), { method: "GET" })).accounts).toEqual([]);
    expect((await signIn("gone@work.test")).result).toEqual({ ok: false, error: "invalid_credentials" });
    expect((await signIn("gone@home.test")).result.ok).toBe(true);
  });

  test("keeps the last way to sign in", async () => {
    const b = new Browser(auth);
    await googleLogin(b, "g-only", "only@work.test");
    await b.call((a) => a.account.addEmail({ email: "only@home.test" }));
    await open(b, linkFrom(lastTo("only@home.test")).url);
    await b.call((a) => a.account.makeMainEmail({ email: "only@home.test" }));
    expect(await b.call((a) => a.account.removeEmail({ email: "only@work.test" }))).toEqual({ ok: false, error: "last_sign_in_method" });
    expect((await emails(b)).extra).toEqual(["only@work.test"]);
  });
});

describe("workspaces", () => {
  test("an invite to an extra e-mail joins this account, and colleagues see that e-mail", async () => {
    const { b: boss } = await person("boss@work.test");
    const made = await boss.call((a) => a.workspaces.create({ name: "Work" }));
    const { b, user } = await person("kaarel@home.test");
    await b.call((a) => a.workspaces.create({ name: "Home" }));
    await boss.call((a) => a.workspaces.invite({ email: "kaarel@work.test", role: "member" }));
    const { token } = linkFrom(lastTo("kaarel@work.test"));
    const mismatch = { ok: false, error: "invite_email_mismatch" } as const;
    expect(await b.call((a) => a.workspaces.acceptInvite({ token }))).toEqual(mismatch);
    const link = await askFor(b, "kaarel@work.test");
    expect(await b.call((a) => a.workspaces.acceptInvite({ token }))).toEqual(mismatch);
    await open(b, link);
    expect((await b.call((a) => a.workspaces.acceptInvite({ token }))).ok).toBe(true);
    expect((await b.call((a) => a.workspaces.list(), { method: "GET" })).map((row) => row.workspace.name)).toEqual(["Work", "Home"]);

    const seen = async () =>
      (await boss.call((a) => a.workspaces.members(), { method: "GET" })).find((member) => member.user.id === user.id)?.user.email;
    expect(await seen()).toBe("kaarel@work.test");
    expect(await boss.call((a) => a.workspaces.invite({ email: "kaarel@work.test", role: "member" }))).toEqual({ ok: false, error: "already_member" });

    const pick = (email: string | null) => b.call((a) => a.workspaces.setEmail({ email, workspaceId: made.ok ? made.workspace.id : "" }));
    expect(await pick("boss@work.test")).toEqual({ ok: false, error: "not_found" });
    expect(await pick(null)).toEqual({ ok: true });
    expect(await seen()).toBe("kaarel@home.test");
    await pick("kaarel@work.test");
    await b.call((a) => a.account.makeMainEmail({ email: "kaarel@work.test" }));
    await b.call((a) => a.account.makeMainEmail({ email: "kaarel@home.test" }));
    expect(await seen()).toBe("kaarel@work.test");
    await b.call((a) => a.account.removeEmail({ email: "kaarel@work.test" }));
    expect(await seen()).toBe("kaarel@home.test");
  });
});
