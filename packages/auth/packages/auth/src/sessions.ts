import { type Core, type RequestContext, type SessionWithUser, alertUser, hit, safeNext } from "./core.js";
import { verifyPassword } from "./password-hash.js";
import { hmac, randomToken, safeEqual, sha256 } from "./crypto.js";
import type { Db, Row } from "./db.js";
import { AuthException } from "./errors.js";
import type { Session, SignInMethod, User } from "./types.js";

const DAY = 86_400;
const CHALLENGE_SECONDS = 600;
const SETUP_SECONDS = 1800;
const KNOWN_BROWSER_SECONDS = 400 * DAY;
const NEW_ACCOUNT_MS = 3600_000;

export const userColumns = (a: string) =>
  `${a}.id::text as u_id, ${a}.email as u_email, ${a}.email_verified_at is not null as u_verified,
   ${a}.name as u_name, ${a}.image as u_image, ${a}.has_password as u_has_password,
   ${a}.created_at as u_created_at`;

export const toUser = (row: Row): User => ({
  id: String(row.u_id),
  email: String(row.u_email),
  emailVerified: Boolean(row.u_verified),
  name: (row.u_name as string | null) ?? null,
  image: (row.u_image as string | null) ?? null,
  hasPassword: Boolean(row.u_has_password),
  createdAt: new Date(row.u_created_at as string),
});

const sessionColumns = (a: string) =>
  `${a}.id as s_id, ${a}.user_id::text as s_user_id, ${a}.method as s_method, ${a}.workspace_id::text as s_workspace_id,
   ${a}.ip as s_ip, ${a}.user_agent as s_user_agent, ${a}.created_at as s_created_at,
   ${a}.last_seen_at as s_last_seen_at, ${a}.expires_at as s_expires_at, ${a}.provider_email as s_provider_email`;

export const toSession = (row: Row): Session => ({
  id: String(row.s_id),
  userId: String(row.s_user_id),
  method: row.s_method as SignInMethod,
  workspaceId: (row.s_workspace_id as string | null) ?? null,
  ip: (row.s_ip as string | null) ?? null,
  userAgent: (row.s_user_agent as string | null) ?? null,
  createdAt: new Date(row.s_created_at as string),
  lastSeenAt: new Date(row.s_last_seen_at as string),
  expiresAt: new Date(row.s_expires_at as string),
  providerEmail: (row.s_provider_email as string | null) ?? null,
});

/** By e-mail it finds the user of any confirmed address. The returned `email` is always the main one. */
export async function getUser(core: Core, db: Db, where: "id" | "email", value: string): Promise<(User & { passwordHash: string | null }) | null> {
  const [row] = await db.query(
    `select ${userColumns("u")}, u.password_hash from ${core.s}.users u
     where ${where === "id" ? "u.id = $1::uuid" : `u.email = $1 or u.id = (select user_id from ${core.s}.user_emails where email = $1)`}`,
    [value],
  );
  return row ? { ...toUser(row), passwordHash: (row.password_hash as string | null) ?? null } : null;
}

/**
 * True when no other user has the address, as main or extra e-mail. Two tables hold addresses, so no unique index
 * covers both: the lock makes claims of one address wait for each other until the transaction ends.
 */
export async function claimEmail(core: Core, tx: Db, email: string, userId: string | null = null): Promise<boolean> {
  await tx.query("select pg_advisory_xact_lock(hashtext($1))", [`soroi-auth:${core.s}:${email}`]);
  const [taken] = await tx.query(
    `select 1 from ${core.s}.users where email = $1 and id is distinct from $2::uuid
     union all select 1 from ${core.s}.user_emails where email = $1 and user_id is distinct from $2::uuid`,
    [email, userId],
  );
  return !taken;
}

/** Reads the main e-mail and holds the user row, so e-mail changes and workspace picks of one user do not overlap. */
export async function lockMainEmail(core: Core, tx: Db, userId: string): Promise<string> {
  const [row] = await tx.query<{ email: string }>(`select email from ${core.s}.users where id = $1::uuid for update`, [userId]);
  if (!row) throw new AuthException("not_signed_in");
  return row.email;
}

export async function insertUser(
  core: Core,
  data: { email: string; name?: string | null; image?: string | null; passwordHash?: string | null; verified: boolean },
  then?: (user: User, tx: Db) => Promise<void>,
): Promise<User> {
  return core.db.transaction(async (tx) => {
    if (!(await claimEmail(core, tx, data.email))) throw new AuthException("email_taken");
    const [row] = await tx.query(
      `insert into ${core.s}.users as u (email, name, image, password_hash, email_verified_at)
       values ($1, $2, $3, $4, case when $5::boolean then now() end)
       returning ${userColumns("u")}`,
      [data.email, data.name ?? null, data.image ?? null, data.passwordHash ?? null, data.verified],
    );
    const user = toUser(row!);
    await then?.(user, tx);
    await core.config.onUserCreated?.(user, tx);
    return user;
  });
}

export async function createSession(
  core: Core,
  ctx: RequestContext,
  userId: string,
  method: SignInMethod,
  providerEmail: string | null = null,
): Promise<string> {
  const token = randomToken();
  await core.db.query(
    `insert into ${core.s}.sessions (id, user_id, method, workspace_id, ip, user_agent, expires_at, provider_email)
     values ($1, $2::uuid, $3,
       (select workspace_id from ${core.s}.members where user_id = $2::uuid order by created_at limit 1),
       $4, $5, now() + make_interval(days => $6::int), $7)`,
    [sha256(token), userId, method, ctx.ip, ctx.userAgent?.slice(0, 500) ?? null, core.sessionDays, providerEmail],
  );
  ctx.setCookie(core.cookies.session, token, core.sessionDays * DAY);
  ctx.cache.session = undefined;
  await noticeNewBrowser(core, ctx, userId);
  return token;
}

async function noticeNewBrowser(core: Core, ctx: RequestContext, userId: string): Promise<void> {
  const proof = hmac(core.keys.browser, `known:${userId}`);
  const known = safeEqual(ctx.cookie(core.cookies.known) ?? "", proof);
  ctx.setCookie(core.cookies.known, proof, KNOWN_BROWSER_SECONDS);
  if (known) return;
  const user = await getUser(core, core.db, "id", userId);
  if (user && Date.now() - user.createdAt.getTime() > NEW_ACCOUNT_MS) alertUser(core, ctx, user, "new_sign_in");
}

async function loadCookieSession(core: Core, ctx: RequestContext): Promise<SessionWithUser | null> {
  const token = ctx.cookie(core.cookies.session);
  if (!token || token.length > 200) return null;
  const [row] = await core.db.query(
    `select ${sessionColumns("se")}, se.reauth_at as s_reauth_at, ${userColumns("u")}
     from ${core.s}.sessions se join ${core.s}.users u on u.id = se.user_id
     where se.id = $1 and se.expires_at > now()`,
    [sha256(token)],
  );
  if (!row) {
    ctx.clearCookie(core.cookies.session);
    return null;
  }
  const session = toSession(row);
  const user = toUser(row);
  const now = Date.now();
  // Sliding expiry: a session used on a new day gets a full new period, so only a long
  // absence signs a person out. It writes at most once a day per session.
  // The database moves only when the cookie moves too; where cookies cannot be set
  // (a Next.js server component), the next action or route handler does the refresh.
  // `withRequest` cannot know this: its caller must send `headers` with the response.
  const periodMs = core.sessionDays * DAY * 1000;
  const refreshAfterMs = Math.min(DAY * 1000, periodMs / 2);
  let refreshed = false;
  if (session.expiresAt.getTime() - now < periodMs - refreshAfterMs) {
    if (await ctx.setCookie(core.cookies.session, token, core.sessionDays * DAY)) {
      const [updated] = await core.db.query<{ expires_at: string; last_seen_at: string }>(
        `update ${core.s}.sessions set expires_at = now() + make_interval(days => $2::int), last_seen_at = now()
         where id = $1 returning expires_at, last_seen_at`,
        [session.id, core.sessionDays],
      );
      if (updated) {
        session.expiresAt = new Date(updated.expires_at);
        session.lastSeenAt = new Date(updated.last_seen_at);
      }
      refreshed = true;
    }
  }
  if (!refreshed && now - session.lastSeenAt.getTime() > 5 * 60_000) {
    await core.db.query(`update ${core.s}.sessions set last_seen_at = now() where id = $1`, [session.id]);
  }
  return { user, session, reauthAt: new Date(row.s_reauth_at as string) };
}

export function readSession(core: Core, ctx: RequestContext): Promise<SessionWithUser | null> {
  ctx.cache.session ??= (async () => (await loadCookieSession(core, ctx)) ?? (await core.bearer?.(core, ctx)) ?? null)();
  return ctx.cache.session;
}

/** `browser: true` refuses API tokens, for account changes that only the person may make. */
export async function requireSession(
  core: Core,
  ctx: RequestContext,
  options: { browser?: boolean } = {},
): Promise<SessionWithUser> {
  const current = await readSession(core, ctx);
  if (!current) throw new AuthException("not_signed_in");
  if (options.browser && current.session.method === "token") throw new AuthException("forbidden");
  return current;
}

export async function signOut(core: Core, ctx: RequestContext): Promise<void> {
  const token = ctx.cookie(core.cookies.session);
  if (token) await core.db.query(`delete from ${core.s}.sessions where id = $1`, [sha256(token)]);
  ctx.clearCookie(core.cookies.session);
  ctx.cache.session = Promise.resolve(null);
}

export async function deleteUserSessions(core: Core, db: Db, userId: string, exceptId?: string): Promise<void> {
  await db.query(`delete from ${core.s}.sessions where user_id = $1::uuid and id <> $2`, [userId, exceptId ?? ""]);
}

/**
 * Ends every way back in that a stolen session could have left: other sessions, API tokens, OAuth connections,
 * pending e-mail changes and two-factor steps. Used after a password reset or an admin password change.
 */
export async function revokeAccess(core: Core, db: Db, userId: string, exceptSessionId?: string): Promise<void> {
  await deleteUserSessions(core, db, userId, exceptSessionId);
  await db.query(`delete from ${core.s}.api_tokens where user_id = $1::uuid`, [userId]);
  await db.query(`delete from ${core.s}.oauth_token where user_id = $1`, [userId]);
  await db.query(`delete from ${core.s}.oauth_authorization where user_id = $1`, [userId]);
  await db.query(`delete from ${core.s}.email_tokens where user_id = $1::uuid and kind in ('change_email', 'add_email')`, [userId]);
  await db.query(`delete from ${core.s}.challenges where user_id = $1::uuid`, [userId]);
}

/** How long a sign-in or re-authentication counts as recent. */
export const RECENT_MS = 15 * 60_000;

export async function renewRecent(core: Core, current: SessionWithUser): Promise<void> {
  await core.db.query(`update ${core.s}.sessions set reauth_at = now() where id = $1`, [current.session.id]);
  current.reauthAt = new Date();
}

/**
 * Sensitive changes need a recent sign-in, so a stolen session cookie alone cannot add a way back in.
 * A user with a password can pass it instead. That also renews the window, unless two-factor is on:
 * then only a code does, so a stolen password does not open every other sensitive change.
 */
export async function requireRecent(core: Core, current: SessionWithUser, password?: unknown): Promise<void> {
  if (current.session.method === "token") throw new AuthException("forbidden");
  // Reads the password hash only to check a typed password. App database roles may not read it,
  // so apps send people to Account's /reauth instead.
  const user = typeof password === "string" ? await getUser(core, core.db, "id", current.user.id) : null;
  if (user?.passwordHash && typeof password === "string") {
    if (!(await hit(core, `confirm-password:${user.id}`, 10, 900))) throw new AuthException("rate_limited");
    if (!(await verifyPassword(user.passwordHash, password))) throw new AuthException("invalid_credentials");
    if (!(await twoFactorEnabled(core, user.id))) await renewRecent(core, current);
    return;
  }
  const at = current.reauthAt?.getTime() ?? 0;
  if (Date.now() - at > RECENT_MS) throw new AuthException("reauth_required");
}

export async function twoFactorEnabled(core: Core, userId: string): Promise<boolean> {
  if (!core.modules.twoFactor) return false;
  const [row] = await core.db.query(
    `select 1 from ${core.s}.two_factor where user_id = $1::uuid and enabled_at is not null`,
    [userId],
  );
  return !!row;
}

export type SignInStep = { next: "signed_in" | "two_factor" | "two_factor_setup"; redirectTo: string };

/** Creates the session, or a two-factor challenge when the user has 2FA on or must turn it on first. */
export async function finishSignIn(
  core: Core,
  ctx: RequestContext,
  userId: string,
  method: SignInMethod,
  next?: string | null,
  providerEmail: string | null = null,
): Promise<SignInStep> {
  const target = safeNext(core, next, core.pages.afterSignIn);
  const enabled = await twoFactorEnabled(core, userId);
  if (enabled || core.twoFactorRequired) {
    const challenge = randomToken();
    const seconds = enabled ? CHALLENGE_SECONDS : SETUP_SECONDS;
    await core.db.query(
      `insert into ${core.s}.challenges (id, user_id, method, next, expires_at, provider_email)
       values ($1, $2::uuid, $3, $4, now() + make_interval(secs => $5::int), $6)`,
      [sha256(challenge), userId, method, target, seconds, providerEmail],
    );
    ctx.setCookie(core.cookies.challenge, challenge, seconds);
    return enabled
      ? { next: "two_factor", redirectTo: core.pages.twoFactor }
      : { next: "two_factor_setup", redirectTo: core.pages.twoFactorSetup };
  }
  await createSession(core, ctx, userId, method, providerEmail);
  return { next: "signed_in", redirectTo: target };
}

export async function listSessions(core: Core, ctx: RequestContext): Promise<(Session & { current: boolean })[]> {
  const { session, user } = await requireSession(core, ctx, { browser: true });
  const rows = await core.db.query(
    `select ${sessionColumns("se")} from ${core.s}.sessions se
     where se.user_id = $1::uuid and se.expires_at > now() order by se.last_seen_at desc`,
    [user.id],
  );
  return rows.map((row) => ({ ...toSession(row), current: row.s_id === session.id }));
}
