import {
  type Core,
  type RequestContext,
  alertUser,
  assertSameOrigin,
  consumeEmailToken,
  issueEmailToken,
  limit,
  link,
  peekEmailToken,
  requireEmail,
  safeNext,
  signInLink,
} from "./core.js";
import { safeEqual } from "./crypto.js";
import type { Db } from "./db.js";
import { AuthException } from "./errors.js";
import { hashPassword, verifyPassword } from "./password-hash.js";
import { browserHash, checkEmail, checkPassword, verifyLink } from "./password.js";
import * as twoFactor from "./modules/two-factor.js";
import {
  claimEmail,
  deleteUserSessions,
  finishSignIn,
  getUser,
  lockMainEmail,
  readSession,
  renewRecent,
  requireRecent,
  requireSession,
  revokeAccess,
  signOut,
  twoFactorEnabled,
} from "./sessions.js";
import type { OAuthProviderId } from "./types.js";

const CHANGE_EMAIL_SECONDS = 24 * 3600;

/**
 * Renews the recent sign-in window. Users with two-factor on give a code, others their password.
 * Users with neither sign in again instead.
 */
export async function reauthenticate(core: Core, ctx: RequestContext, input: { password?: string; code?: string }) {
  assertSameOrigin(core, ctx);
  const current = await requireSession(core, ctx, { browser: true });
  if (await twoFactorEnabled(core, current.user.id)) {
    await twoFactor.confirm(core, ctx, current.user.id, input?.code);
    await renewRecent(core, current);
    return { ok: true as const };
  }
  if (!current.user.hasPassword) throw new AuthException("reauth_required");
  if (typeof input?.password !== "string") throw new AuthException("invalid_credentials");
  await requireRecent(core, current, input.password);
  return { ok: true as const };
}

/**
 * With a password, `current` must be right. Without one (Google only), the user sets a first password,
 * which needs a recent sign-in. Other sessions and pending e-mail changes end.
 */
export async function changePassword(core: Core, ctx: RequestContext, input: { current?: string; next: string }) {
  assertSameOrigin(core, ctx);
  const current = await requireSession(core, ctx, { browser: true });
  const { user, session } = current;
  const next = checkPassword(core, input?.next);
  const stored = await getUser(core, core.db, "id", user.id);
  if (stored?.passwordHash) {
    await limit(core, `confirm-password:${user.id}`, 10, 900);
    if (typeof input?.current !== "string" || !(await verifyPassword(stored.passwordHash, input.current))) {
      throw new AuthException("invalid_credentials");
    }
  } else {
    await requireRecent(core, current);
  }
  await core.db.transaction(async (tx) => {
    await tx.query(`update ${core.s}.users set password_hash = $2, updated_at = now() where id = $1::uuid`, [
      user.id,
      await hashPassword(next),
    ]);
    await deleteUserSessions(core, tx, user.id, session.id);
    await tx.query(`delete from ${core.s}.email_tokens where user_id = $1::uuid and kind in ('change_email', 'add_email')`, [
      user.id,
    ]);
  });
  core.background(() => core.sendEmail("passwordChanged", user.email, { appName: core.appName, email: user.email, name: user.name }));
  return { ok: true as const };
}

/** Sends a link to the new address. The e-mail changes when that link is opened while signed in as this user. */
export async function changeEmail(core: Core, ctx: RequestContext, input: { email: string; password?: string }) {
  assertSameOrigin(core, ctx);
  const current = await requireSession(core, ctx, { browser: true });
  const { user } = current;
  requireEmail(core);
  const email = checkEmail(input?.email);
  if (email === user.email) return { ok: true as const };
  await requireRecent(core, current, input?.password);
  await limit(core, `change-email:${user.id}`, 5, 3600);
  if (await getUser(core, core.db, "email", email)) throw new AuthException("email_taken");
  const token = await issueEmailToken(core, core.db, "change_email", user.id, email, CHANGE_EMAIL_SECONDS);
  core.background(() => core.sendEmail("changeEmail", email, { appName: core.appName, url: verifyLink(core, token), email, name: user.name }));
  return { ok: true as const };
}

/** The confirmed e-mails, and the address that waits for its link. Only the main one resets the password and signs in with a provider. */
export async function emails(core: Core, ctx: RequestContext) {
  const { user } = await requireSession(core, ctx, { browser: true });
  const extra = await core.db.query<{ email: string }>(
    `select email from ${core.s}.user_emails where user_id = $1::uuid order by verified_at`,
    [user.id],
  );
  const [pending] = await core.db.query<{ email: string }>(
    `select email from ${core.s}.email_tokens where user_id = $1::uuid and kind = 'add_email' and expires_at > now()`,
    [user.id],
  );
  return { main: user.email, extra: extra.map((row) => row.email), pending: pending?.email ?? null };
}

/** Sends a link to the address. It joins the account when that link is opened while signed in as this user; then the browser goes to `next`. */
export async function addEmail(core: Core, ctx: RequestContext, input: { email: string; password?: string; next?: string }) {
  assertSameOrigin(core, ctx);
  const current = await requireSession(core, ctx, { browser: true });
  const { user } = current;
  requireEmail(core);
  if (!user.emailVerified) throw new AuthException("email_not_verified");
  const email = checkEmail(input?.email);
  await requireRecent(core, current, input?.password);
  await limit(core, `add-email:${user.id}`, 5, 3600);
  const owner = await getUser(core, core.db, "email", email);
  if (owner && (owner.emailVerified || !core.password?.verifyEmail)) throw new AuthException("email_taken");
  const token = await issueEmailToken(core, core.db, "add_email", user.id, email, CHANGE_EMAIL_SECONDS);
  const next = safeNext(core, input.next, "") || undefined;
  core.background(() => core.sendEmail("changeEmail", email, { appName: core.appName, url: verifyLink(core, token, next), email, name: user.name }));
  return { ok: true as const };
}

/** Swaps the main e-mail with a confirmed extra one. The old main e-mail stays on the account and gets a notice. */
export async function makeMainEmail(core: Core, ctx: RequestContext, input: { email: string; password?: string }) {
  assertSameOrigin(core, ctx);
  const current = await requireSession(core, ctx, { browser: true });
  const { user } = current;
  const email = checkEmail(input?.email);
  await requireRecent(core, current, input?.password);
  const old = await core.db.transaction(async (tx) => {
    const main = await lockMainEmail(core, tx, user.id);
    if (main === email) return null;
    const [extra] = await tx.query(`delete from ${core.s}.user_emails where user_id = $1::uuid and email = $2 returning email`, [user.id, email]);
    if (!extra) throw new AuthException("not_found");
    await tx.query(`update ${core.s}.users set email = $2, email_verified_at = now(), updated_at = now() where id = $1::uuid`, [user.id, email]);
    await tx.query(`insert into ${core.s}.user_emails (email, user_id) values ($1, $2::uuid)`, [main, user.id]);
    return main;
  });
  if (old) {
    core.background(() =>
      core.sendEmail("emailChanged", old, { appName: core.appName, url: core.origin, email: old, name: user.name, newEmail: email }),
    );
  }
  return { ok: true as const };
}

/**
 * Removes an extra e-mail and everything that signs in through it: provider accounts with this address and their
 * sessions. Workspaces that showed it show the main e-mail again. The removed address gets a notice.
 */
export async function removeEmail(core: Core, ctx: RequestContext, input: { email: string; password?: string }) {
  assertSameOrigin(core, ctx);
  const current = await requireSession(core, ctx, { browser: true });
  const { user, session } = current;
  const email = checkEmail(input?.email);
  await requireRecent(core, current, input?.password);
  await core.db.transaction(async (tx) => {
    if ((await lockMainEmail(core, tx, user.id)) === email) throw new AuthException("main_email");
    const [removed] = await tx.query(`delete from ${core.s}.user_emails where user_id = $1::uuid and email = $2 returning email`, [user.id, email]);
    if (!removed) throw new AuthException("not_found");
    const unlinked = await tx.query(`delete from ${core.s}.accounts where user_id = $1::uuid and lower(email) = $2 returning provider`, [user.id, email]);
    if (unlinked.length && !user.hasPassword) {
      const [left] = await tx.query(`select 1 from ${core.s}.accounts where user_id = $1::uuid`, [user.id]);
      if (!left) throw new AuthException("last_sign_in_method");
    }
    await tx.query(`delete from ${core.s}.sessions where user_id = $1::uuid and provider_email = $2 and id <> $3`, [user.id, email, session.id]);
    await tx.query(`delete from ${core.s}.challenges where user_id = $1::uuid and provider_email = $2`, [user.id, email]);
    await tx.query(`update ${core.s}.members set email = null where user_id = $1::uuid and email = $2`, [user.id, email]);
  });
  core.background(() => core.sendEmail("emailRemoved", email, { appName: core.appName, email, name: user.name }));
  return { ok: true as const };
}

/**
 * Anyone can sign up with an address that is not theirs. The add link proves who owns it, so a sign-up that waits
 * for its own link gives way. Nobody can sign in to such an account while `verifyEmail` is on.
 */
async function dropUnconfirmedSignUp(core: Core, tx: Db, email: string): Promise<boolean> {
  if (!core.password?.verifyEmail) return false;
  const dropped = await tx.query(
    `delete from ${core.s}.users u where email = $1 and email_verified_at is null
     and not exists (select 1 from ${core.s}.members where user_id = u.id) returning id`,
    [email],
  );
  return dropped.length > 0;
}

/** Handles `/auth/verify?token=` for sign-up, e-mail change and extra e-mail links. Returns where to redirect. */
export async function verifyEmailLink(core: Core, ctx: RequestContext, token: string, next?: string | null): Promise<string> {
  const peeked = await peekEmailToken(core, token);
  const adding = peeked?.kind === "add_email";
  const back = safeNext(core, next, core.pages.verified);
  if (adding || peeked?.kind === "change_email") {
    // Only the account owner, signed in, can move the account to the new address or add it.
    // A stranger who opens the link cannot complete the change.
    const current = await readSession(core, ctx);
    if (adding && current && current.user.id !== peeked.userId) return link(core, back, { error: "forbidden" });
    if (!current || current.user.id !== peeked.userId || current.session.method === "token") {
      return signInLink(core, { next: `${ctx.url.pathname}${ctx.url.search}` });
    }
  }
  const pending = ctx.cookie(core.cookies.pending);
  const result = await core.db.transaction(async (tx) => {
    const consumed = await consumeEmailToken(core, tx, ["verify_email", "change_email", "add_email"], token);
    if (typeof consumed === "string") return consumed;
    if (consumed.kind === "add_email") {
      if (!(await claimEmail(core, tx, consumed.email)) && !(await dropUnconfirmedSignUp(core, tx, consumed.email))) {
        return "email_taken" as const;
      }
      const [user] = await tx.query<{ email: string; name: string | null }>(
        `select email, name from ${core.s}.users where id = $1::uuid`,
        [consumed.userId],
      );
      await tx.query(`insert into ${core.s}.user_emails (email, user_id) values ($1, $2::uuid)`, [consumed.email, consumed.userId]);
      return { ...consumed, oldEmail: user!.email, name: user!.name, sameBrowser: false, passwordDropped: false };
    }
    if (consumed.kind === "change_email") {
      if (!(await claimEmail(core, tx, consumed.email, consumed.userId))) return "email_taken" as const;
      const [old] = await tx.query<{ email: string; name: string | null }>(
        `select email, name from ${core.s}.users where id = $1::uuid for update`,
        [consumed.userId],
      );
      await tx.query(`delete from ${core.s}.user_emails where email = $1`, [consumed.email]);
      await tx.query(
        `update ${core.s}.users set email = $2, email_verified_at = now(), updated_at = now() where id = $1::uuid`,
        [consumed.userId, consumed.email],
      );
      await tx.query(`update ${core.s}.members set email = null where user_id = $1::uuid and email = $2`, [consumed.userId, old!.email]);
      return { ...consumed, oldEmail: old?.email ?? null, name: old?.name ?? null, sameBrowser: false, passwordDropped: false };
    }
    const [user] = await tx.query<{ verified: boolean }>(
      `select email_verified_at is not null as verified from ${core.s}.users where id = $1::uuid and email = $2 for update`,
      [consumed.userId, consumed.email],
    );
    if (!user) return "invalid_token" as const;
    const sameBrowser = !!pending && !!consumed.browser && safeEqual(browserHash(core, pending), consumed.browser);
    await tx.query(
      `update ${core.s}.users set email_verified_at = coalesce(email_verified_at, now()), updated_at = now() where id = $1::uuid`,
      [consumed.userId],
    );
    // Whoever signed up is not the one who opened the link, so the password they set may not be the owner's.
    if (!user.verified && !sameBrowser) {
      await tx.query(`update ${core.s}.users set password_hash = null where id = $1::uuid`, [consumed.userId]);
      await revokeAccess(core, tx, consumed.userId);
    }
    return { ...consumed, oldEmail: null, name: null, sameBrowser, passwordDropped: !user.verified && !sameBrowser };
  });
  if (typeof result === "string") return link(core, adding ? back : core.pages.error, { error: result });
  if (result.kind === "add_email") {
    const main = result.oldEmail!;
    core.background(() =>
      core.sendEmail("emailAdded", main, { appName: core.appName, email: main, name: result.name, newEmail: result.email }),
    );
    return back;
  }
  if (result.kind === "change_email") {
    if (result.oldEmail) {
      const oldEmail = result.oldEmail;
      core.background(() =>
        core.sendEmail("emailChanged", oldEmail, {
          appName: core.appName,
          url: core.origin,
          email: oldEmail,
          name: result.name,
          newEmail: result.email,
        }),
      );
    }
    return core.pages.verified;
  }
  // The link signs in only the browser that signed up. Opened anywhere else it only verifies the e-mail,
  // so a link someone forwards or plants does not sign the opener into that account.
  if (!result.sameBrowser) {
    return link(core, core.pages.signIn, { verified: result.passwordDropped ? "reset" : "1" });
  }
  ctx.clearCookie(core.cookies.pending);
  const step = await finishSignIn(core, ctx, result.userId, "email_link", safeNext(core, next, core.pages.verified));
  return step.redirectTo;
}

export async function linkedAccounts(core: Core, ctx: RequestContext) {
  const { user } = await requireSession(core, ctx, { browser: true });
  const rows = await core.db.query<{ provider: OAuthProviderId; email: string | null; created_at: string }>(
    `select provider, email, created_at from ${core.s}.accounts where user_id = $1::uuid order by created_at`,
    [user.id],
  );
  return {
    hasPassword: user.hasPassword,
    accounts: rows.map((row) => ({ provider: row.provider, email: row.email, createdAt: new Date(row.created_at) })),
  };
}

/** Refuses to remove the last way to sign in. */
export async function unlink(core: Core, ctx: RequestContext, input: { provider: OAuthProviderId; password?: string }) {
  assertSameOrigin(core, ctx);
  const current = await requireSession(core, ctx, { browser: true });
  await requireRecent(core, current, input?.password);
  const linked = await linkedAccounts(core, ctx);
  const others = linked.accounts.filter((account) => account.provider !== input?.provider).length;
  if (!current.user.hasPassword && others === 0) throw new AuthException("last_sign_in_method");
  await core.db.query(`delete from ${core.s}.accounts where user_id = $1::uuid and provider = $2`, [current.user.id, input?.provider]);
  alertUser(core, ctx, current.user, "account_unlinked");
  return { ok: true as const };
}

/** Deletes the user and everything that cascades from it. Workspaces they own alone go too. */
export async function deleteAccount(core: Core, ctx: RequestContext, input: { password?: string } = {}) {
  assertSameOrigin(core, ctx);
  const current = await requireSession(core, ctx, { browser: true });
  const { user } = current;
  await requireRecent(core, current, input?.password);
  await core.db.transaction(async (tx) => {
    const [shared] = await tx.query(
      `select 1 from ${core.s}.members m
       where m.user_id = $1::uuid and m.role = $2
         and exists (select 1 from ${core.s}.members o where o.workspace_id = m.workspace_id and o.user_id <> m.user_id)`,
      [user.id, core.roles[0]],
    );
    if (shared) throw new AuthException("transfer_ownership_first");
    await tx.query(
      `delete from ${core.s}.workspaces w where exists (
         select 1 from ${core.s}.members m where m.workspace_id = w.id and m.user_id = $1::uuid and m.role = $2)`,
      [user.id, core.roles[0]],
    );
    await revokeAccess(core, tx, user.id);
    await tx.query(`delete from ${core.s}.users where id = $1::uuid`, [user.id]);
  });
  await signOut(core, ctx);
  alertUser(core, ctx, user, "account_deleted");
  return { ok: true as const };
}
