import { describe, expect, test } from "bun:test";
import { CORE } from "../src/index.js";
import { base32Decode } from "../src/crypto.js";
import { totpCode } from "../src/modules/two-factor.js";
import { Browser, linkFrom, setup } from "./helpers.js";

const codeFor = (secret: string, offset = 0) => totpCode(base32Decode(secret), Math.floor(Date.now() / 30_000) + offset);

describe("two-factor", () => {
  const { auth } = setup({ twoFactor: { issuer: "Acme" }, pages: { twoFactor: "/login/code", afterSignIn: "/app" } });

  async function enrolled(email: string) {
    await auth.users.create({ email, password: "long enough pw" });
    const browser = new Browser(auth);
    await browser.call((a) => a.password.signIn({ email, password: "long enough pw" }));
    const setupResult = await browser.call((a) => a.twoFactor.setup());
    if (!setupResult.ok) throw new Error(setupResult.error);
    expect(setupResult.uri).toStartWith("otpauth://totp/Acme%3A");
    expect(await browser.call((a) => a.twoFactor.enable({ code: "000000" }))).toEqual({ ok: false, error: "invalid_code" });
    const enabled = await browser.call((a) => a.twoFactor.enable({ code: codeFor(setupResult.secret) }));
    if (!enabled.ok) throw new Error(enabled.error);
    return { browser, secret: setupResult.secret, recoveryCodes: enabled.recoveryCodes };
  }

  test("sign-in asks for a code, then the code signs in", async () => {
    const { secret } = await enrolled("tf@example.com");
    const browser = new Browser(auth);
    const first = await browser.call((a) => a.password.signIn({ email: "tf@example.com", password: "long enough pw", next: "/app/deep" }));
    expect(first).toEqual({ ok: true, next: "two_factor", redirectTo: "/login/code" });
    expect(await browser.call((a) => a.user(), { method: "GET" })).toBeNull();
    expect(await browser.call((a) => a.twoFactor.verify({ code: "123456" }))).toEqual({ ok: false, error: "invalid_code" });
    // The code that `enable` used cannot be used again; the next step's code works.
    const result = await browser.call((a) => a.twoFactor.verify({ code: codeFor(secret, 1) }));
    expect(result).toEqual({ ok: true, redirectTo: "/app/deep" });
    expect((await browser.call((a) => a.session(), { method: "GET" }))?.session.method).toBe("password");
  });

  test("a code works only once", async () => {
    const { secret } = await enrolled("replay@example.com");
    const a = new Browser(auth);
    await a.call((x) => x.password.signIn({ email: "replay@example.com", password: "long enough pw" }));
    expect((await a.call((x) => x.twoFactor.verify({ code: codeFor(secret, 1) }))).ok).toBe(true);
    const b = new Browser(auth);
    await b.call((x) => x.password.signIn({ email: "replay@example.com", password: "long enough pw" }));
    expect(await b.call((x) => x.twoFactor.verify({ code: codeFor(secret, 1) }))).toEqual({ ok: false, error: "invalid_code" });
  });

  test("recovery codes work once each", async () => {
    const { recoveryCodes } = await enrolled("rec@example.com");
    expect(recoveryCodes).toHaveLength(10);
    const a = new Browser(auth);
    await a.call((x) => x.password.signIn({ email: "rec@example.com", password: "long enough pw" }));
    expect((await a.call((x) => x.twoFactor.verify({ code: recoveryCodes[0]!.toLowerCase() }))).ok).toBe(true);
    expect(await a.call((x) => x.twoFactor.status(), { method: "GET" })).toEqual({ enabled: true, recoveryCodesLeft: 9 });
    const b = new Browser(auth);
    await b.call((x) => x.password.signIn({ email: "rec@example.com", password: "long enough pw" }));
    expect(await b.call((x) => x.twoFactor.verify({ code: recoveryCodes[0]! }))).toEqual({ ok: false, error: "invalid_code" });
  });

  test("five wrong codes end the challenge", async () => {
    await enrolled("brute@example.com");
    const a = new Browser(auth);
    await a.call((x) => x.password.signIn({ email: "brute@example.com", password: "long enough pw" }));
    for (let i = 0; i < 5; i++) expect(await a.call((x) => x.twoFactor.verify({ code: "000000" }))).toEqual({ ok: false, error: "invalid_code" });
    expect(await a.call((x) => x.twoFactor.verify({ code: "000000" }))).toEqual({ ok: false, error: "challenge_expired" });
  });

  test("verify without a challenge fails", async () => {
    expect(await new Browser(auth).call((x) => x.twoFactor.verify({ code: "123456" }))).toEqual({ ok: false, error: "challenge_expired" });
  });

  test("enable signs out other sessions; disable needs a code", async () => {
    await auth.users.create({ email: "other@example.com", password: "long enough pw" });
    const other = new Browser(auth);
    await other.call((x) => x.password.signIn({ email: "other@example.com", password: "long enough pw" }));
    const main = new Browser(auth);
    await main.call((x) => x.password.signIn({ email: "other@example.com", password: "long enough pw" }));
    const s = await main.call((x) => x.twoFactor.setup());
    if (!s.ok) throw new Error(s.error);
    await main.call((x) => x.twoFactor.enable({ code: codeFor(s.secret) }));
    expect(await other.call((x) => x.user(), { method: "GET" })).toBeNull();
    expect(await main.call((x) => x.twoFactor.setup())).toEqual({ ok: false, error: "two_factor_already_enabled" });
    expect(await main.call((x) => x.twoFactor.disable({ code: "000000" }))).toEqual({ ok: false, error: "invalid_code" });
    expect(await main.call((x) => x.twoFactor.disable({ code: codeFor(s.secret, 1) }))).toEqual({ ok: true });
    expect(await main.call((x) => x.twoFactor.status(), { method: "GET" })).toEqual({ enabled: false, recoveryCodesLeft: 0 });
  });

  test("the TOTP secret is encrypted in the database", async () => {
    const [row] = await auth[CORE].db.query<{ secret: string }>(`select secret from ${auth[CORE].s}.two_factor limit 1`);
    expect(row!.secret).not.toMatch(/^[A-Z2-7]+$/);
  });
});

describe("required two-factor", () => {
  const { auth, sent } = setup({ twoFactor: { issuer: "Acme", required: true }, pages: { twoFactorSetup: "/login/setup", afterSignIn: "/app" } });
  const email = "must@example.com";
  const password = "long enough pw";

  test("nobody gets a session before the authenticator works, and nobody can turn it off", async () => {
    await auth.users.create({ email, password });
    const browser = new Browser(auth);
    const first = await browser.call((a) => a.password.signIn({ email, password, next: "/app/deep" }));
    expect(first).toEqual({ ok: true, next: "two_factor_setup", redirectTo: "/login/setup" });
    expect(await browser.call((a) => a.user(), { method: "GET" })).toBeNull();
    expect(await new Browser(auth).call((a) => a.twoFactor.startEnrolment())).toEqual({ ok: false, error: "challenge_expired" });

    const started = await browser.call((a) => a.twoFactor.startEnrolment());
    if (!started.ok) throw new Error(started.error);
    expect(await browser.call((a) => a.twoFactor.finishEnrolment({ code: "000000" }))).toEqual({ ok: false, error: "invalid_code" });
    expect(await browser.call((a) => a.user(), { method: "GET" })).toBeNull();
    const done = await browser.call((a) => a.twoFactor.finishEnrolment({ code: codeFor(started.secret) }));
    expect(done).toMatchObject({ ok: true, redirectTo: "/app/deep" });
    expect((await browser.call((a) => a.user(), { method: "GET" }))?.email).toBe(email);
    expect(await browser.call((a) => a.twoFactor.disable({ code: codeFor(started.secret, 1) }))).toEqual({ ok: false, error: "two_factor_required" });

    const thief = new Browser(auth);
    expect(await thief.call((a) => a.password.signIn({ email, password }))).toMatchObject({ next: "two_factor" });
    expect(await thief.call((a) => a.twoFactor.startEnrolment())).toEqual({ ok: false, error: "two_factor_already_enabled" });

    const moving = await browser.call((a) => a.twoFactor.startMove({ code: codeFor(started.secret, 1) }));
    if (!moving.ok) throw new Error(moving.error);
    expect(await browser.call((a) => a.twoFactor.finishMove({ code: "000000" }))).toEqual({ ok: false, error: "invalid_code" });
    expect(await browser.call((a) => a.twoFactor.finishMove({ code: codeFor(moving.secret) }))).toMatchObject({ ok: true });
    expect(await thief.call((a) => a.twoFactor.verify({ code: codeFor(moving.secret, 1) }))).toMatchObject({ ok: true });
  });

  test("a new browser, wrong codes and a password reset send a notice; the same browser does not", async () => {
    const person = "notice@example.com";
    await auth.users.create({ email: person, password });
    await auth[CORE].db.query(`update ${auth[CORE].s}.users set created_at = now() - interval '2 days' where email = $1`, [person]);
    const subjects = () => sent.filter((mail) => mail.to === person).map((mail) => mail.subject);
    const browser = new Browser(auth);
    await browser.call((a) => a.password.signIn({ email: person, password }));
    const started = await browser.call((a) => a.twoFactor.startEnrolment());
    if (!started.ok) throw new Error(started.error);
    const done = await browser.call((a) => a.twoFactor.finishEnrolment({ code: codeFor(started.secret) }));
    if (!done.ok) throw new Error(done.error);
    expect(subjects().sort()).toEqual(["New sign-in to app.example.test", "Two-factor sign-in is on for app.example.test"]);

    sent.length = 0;
    await browser.call((a) => a.signOut());
    await browser.call((a) => a.password.signIn({ email: person, password }));
    await browser.call((a) => a.twoFactor.verify({ code: codeFor(started.secret, 1) }));
    expect(subjects()).toEqual([]);

    const thief = new Browser(auth);
    await thief.call((a) => a.password.signIn({ email: person, password }));
    for (let i = 0; i < 4; i++) await thief.call((a) => a.twoFactor.verify({ code: "000000" }));
    expect(subjects()).toEqual(["Someone tried to sign in to app.example.test"]);

    await thief.call((a) => a.password.requestReset({ email: person }));
    const { token } = linkFrom(sent.at(-1));
    await thief.call((a) => a.password.reset({ token, password: "another long pw" }));
    expect(subjects().at(-1)).toBe("Your app.example.test password changed");
  });
});

describe("workspaces", () => {
  const { auth, lastLink } = setup({
    workspaces: { roles: ["owner", "admin", "member"] },
    pages: { acceptInvite: "/invite" },
  });

  async function user(email: string) {
    await auth.users.create({ email, password: "long enough pw" });
    const browser = new Browser(auth);
    await browser.call((a) => a.password.signIn({ email, password: "long enough pw" }));
    return browser;
  }

  test("invites.send invites for an admin without a request, and keeps next in the link", async () => {
    const owner = await user("srv-owner@example.com");
    const created = await owner.call((a) => a.workspaces.create({ name: "Trip" }));
    if (!created.ok) throw new Error(created.error);
    const ownerId = (await owner.call((a) => a.user(), { method: "GET" }))!.id;
    const workspaceId = created.workspace.id;
    const next = "https://split.example.test/g/1";

    expect(await auth.invites.send({ workspaceId, invitedBy: ownerId, email: "Friend@Example.com", role: "member", next })).toEqual({ ok: true });
    const { token, url } = lastLink();
    expect(new URL(url).searchParams.get("next")).toBe(next);
    expect(await auth.workspaces.inviteInfo({ token })).toMatchObject({ ok: true, email: "friend@example.com", workspace: "Trip" });

    const friend = await user("friend@example.com");
    expect(await friend.call((a) => a.workspaces.acceptInvite({ token }))).toMatchObject({ ok: true, role: "member" });
    const friendId = (await friend.call((a) => a.user(), { method: "GET" }))!.id;

    expect(await auth.invites.send({ workspaceId, invitedBy: friendId, email: "z@example.com", role: "member" })).toEqual({ ok: false, error: "forbidden" });
    expect(await auth.invites.send({ workspaceId, invitedBy: ownerId, email: "friend@example.com", role: "member" })).toEqual({ ok: false, error: "already_member" });
    expect(await auth.invites.send({ workspaceId, invitedBy: ownerId, email: "z@example.com", role: "owner" })).toEqual({ ok: false, error: "forbidden" });
    const outsider = await user("srv-outsider@example.com");
    const outsiderId = (await outsider.call((a) => a.user(), { method: "GET" }))!.id;
    expect(await auth.invites.send({ workspaceId, invitedBy: outsiderId, email: "z@example.com", role: "member" })).toEqual({ ok: false, error: "not_found" });
  });

  test("owner invites, invitee accepts, roles limit what members do", async () => {
    const owner = await user("owner@example.com");
    const created = await owner.call((a) => a.workspaces.create({ name: "Acme" }));
    if (!created.ok) throw new Error(created.error);
    expect(await owner.call((a) => a.workspaces.current(), { method: "GET" })).toMatchObject({ workspace: { name: "Acme" }, role: "owner" });

    expect(await owner.call((a) => a.workspaces.invite({ email: "x@example.com", role: "owner" }))).toEqual({ ok: false, error: "forbidden" });
    expect(await owner.call((a) => a.workspaces.invite({ email: "Mem@Example.com", role: "member" }))).toEqual({ ok: true });
    const { token, url } = lastLink();
    expect(url).toStartWith("https://app.example.test/invite?token=");
    expect(await auth.workspaces.inviteInfo({ token })).toMatchObject({ ok: true, email: "mem@example.com", workspace: "Acme", role: "member" });

    const stranger = await user("stranger@example.com");
    expect(await stranger.call((a) => a.workspaces.acceptInvite({ token }))).toEqual({ ok: false, error: "invite_email_mismatch" });

    const member = await user("mem@example.com");
    const accepted = await member.call((a) => a.workspaces.acceptInvite({ token }));
    expect(accepted).toMatchObject({ ok: true, role: "member", workspace: { id: created.workspace.id } });
    expect(await member.call((a) => a.workspaces.acceptInvite({ token }))).toEqual({ ok: false, error: "invalid_token" });

    expect(await member.call((a) => a.workspaces.invite({ email: "y@example.com", role: "member" }))).toEqual({ ok: false, error: "forbidden" });
    expect(await member.call((a) => a.workspaces.rename({ name: "Hacked" }))).toEqual({ ok: false, error: "forbidden" });
    expect((await member.call((a) => a.workspaces.members(), { method: "GET" })).map((m) => m.role)).toEqual(["owner", "member"]);

    const memberId = (await member.call((a) => a.user(), { method: "GET" }))!.id;
    expect(await owner.call((a) => a.workspaces.setRole({ userId: memberId, role: "admin" }))).toEqual({ ok: true });
    expect(await member.call((a) => a.workspaces.rename({ name: "Acme Ltd" }))).toMatchObject({ ok: true });
    const ownerId = (await owner.call((a) => a.user(), { method: "GET" }))!.id;
    expect(await member.call((a) => a.workspaces.removeMember({ userId: ownerId }))).toEqual({ ok: false, error: "forbidden" });
    expect(await owner.call((a) => a.workspaces.leave())).toEqual({ ok: false, error: "owner_cannot_leave" });
    expect(await owner.call((a) => a.account.delete({ password: "long enough pw" }))).toEqual({ ok: false, error: "transfer_ownership_first" });

    expect(await owner.call((a) => a.workspaces.transferOwnership({ userId: memberId }))).toEqual({ ok: true });
    expect(await member.call((a) => a.workspaces.current(), { method: "GET" })).toMatchObject({ role: "owner" });
    expect(await owner.call((a) => a.workspaces.current(), { method: "GET" })).toMatchObject({ role: "admin" });
    expect(await owner.call((a) => a.workspaces.leave())).toEqual({ ok: true });
    expect(await owner.call((a) => a.workspaces.current(), { method: "GET" })).toBeNull();
  });

  test("requireMember checks the role and the workspace", async () => {
    const a = await user("req@example.com");
    const b = await user("req2@example.com");
    const created = await a.call((x) => x.workspaces.create({ name: "Mine" }));
    if (!created.ok) throw new Error(created.error);
    expect((await a.call((x) => x.workspaces.requireMember({ role: "admin" }), { method: "GET" })).role).toBe("owner");
    await expect(b.call((x) => x.workspaces.requireMember({ workspaceId: created.workspace.id }), { method: "GET" })).rejects.toThrow("not_found");
    expect(await b.call((x) => x.workspaces.switch({ workspaceId: created.workspace.id }))).toEqual({ ok: false, error: "not_found" });
    await expect(new Browser(auth).call((x) => x.workspaces.requireMember(), { method: "GET" })).rejects.toThrow("not_signed_in");
  });

  test("a new session opens in the user's first workspace", async () => {
    const a = await user("first@example.com");
    const created = await a.call((x) => x.workspaces.create({ name: "First" }));
    const again = new Browser(auth);
    await again.call((x) => x.password.signIn({ email: "first@example.com", password: "long enough pw" }));
    expect((await again.call((x) => x.workspaces.current(), { method: "GET" }))?.workspace.id).toBe(created.ok ? created.workspace.id : "");
  });
});

describe("API tokens", () => {
  const { auth } = setup({ tokens: { prefix: "acme" } });

  test("a token authenticates as its user and can be revoked", async () => {
    await auth.users.create({ email: "tok@example.com", password: "long enough pw" });
    const browser = new Browser(auth);
    await browser.call((a) => a.password.signIn({ email: "tok@example.com", password: "long enough pw" }));
    const created = await browser.call((a) => a.tokens.create({ name: "CLI", scopes: ["read", "deals:write"], expiresInDays: 30 }));
    if (!created.ok) throw new Error(created.error);
    expect(created.token).toStartWith("acme_");

    const bearer = (token: string) =>
      auth.withRequest(new Request("https://app.example.test/api", { method: "POST", headers: { authorization: `Bearer ${token}` } }));
    const session = await bearer(created.token).session();
    expect(session).toMatchObject({ user: { email: "tok@example.com" }, session: { method: "token" }, scopes: ["read", "deals:write"] });
    expect(await bearer("acme_forged").user()).toBeNull();
    expect(await bearer("other_prefix").user()).toBeNull();

    expect(await bearer(created.token).account.changePassword({ current: "long enough pw", next: "a new password" })).toEqual({ ok: false, error: "forbidden" });
    expect(await bearer(created.token).tokens.create({ name: "chain" })).toEqual({ ok: false, error: "forbidden" });

    const list = await browser.call((a) => a.tokens.list(), { method: "GET" });
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: "CLI", prefix: created.token.slice(0, 11) });
    expect(JSON.stringify(list)).not.toContain(created.token);
    expect(await browser.call((a) => a.tokens.revoke({ id: list[0]!.id }))).toEqual({ ok: true });
    expect(await bearer(created.token).user()).toBeNull();
  });

  test("expired tokens fail", async () => {
    await auth.users.create({ email: "old-tok@example.com", password: "long enough pw" });
    const browser = new Browser(auth);
    await browser.call((a) => a.password.signIn({ email: "old-tok@example.com", password: "long enough pw" }));
    const created = await browser.call((a) => a.tokens.create({ name: "old", expiresInDays: 1 }));
    if (!created.ok) throw new Error(created.error);
    await auth[CORE].db.query(`update ${auth[CORE].s}.api_tokens set expires_at = now() - interval '1 second'`);
    const api = auth.withRequest(new Request("https://app.example.test/api", { headers: { authorization: `Bearer ${created.token}` } }));
    expect(await api.user()).toBeNull();
  });
});
