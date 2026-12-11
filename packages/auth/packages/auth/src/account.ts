import {
  type Core,
  type RequestContext,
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
import { AuthException } from "./errors.js";
import { hashPassword, verifyPassword } from "./password-hash.js";
import { browserHash, checkEmail, checkPassword, verifyLink } from "./password.js";
import * as twoFactor from "./modules/two-factor.js";
import {
  deleteUserSessions,
  finishSignIn,
  getUser,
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
    await twoFactor.confirm(core, current.user.id, input?.code);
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
    await tx.query(`delete from ${core.s}.email_tokens where user_id = $1::uuid and kind = 'change_email'`, [user.id]);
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

/** Handles `/auth/verify?token=` for sign-up and e-mail change links. Returns where to redirect. */
export async function verifyEmailLink(core: Core, ctx: RequestContext, token: string, next?: string | null): Promise<string> {
  const peeked = await peekEmailToken(core, token);
  if (peeked?.kind === "change_email") {
    // Only the account owner, signed in, can move the account to the new address.
    // A stranger who opens the link cannot complete the change.
    const current = await readSession(core, ctx);
    if (!current || current.user.id !== peeked.userId || current.session.method === "token") {
      return signInLink(core, { next: `${ctx.url.pathname}${ctx.url.search}` });
    }
  }
  const pending = ctx.cookie(core.cookies.pending);
  const result = await core.db.transaction(async (tx) => {
    const consumed = await consumeEmailToken(core, tx, ["verify_email", "change_email"], token);
    if (typeof consumed === "string") return consumed;
    if (consumed.kind === "change_email") {
      const [taken] = await tx.query(`select 1 from ${core.s}.users where email = $1 and id <> $2::uuid`, [
        consumed.email,
        consumed.userId,
      ]);
      if (taken) return "email_taken" as const;
      const [old] = await tx.query<{ email: string; name: string | null }>(
        `select email, name from ${core.s}.users where id = $1::uuid`,
        [consumed.userId],
      );
      await tx.query(
        `update ${core.s}.users set email = $2, email_verified_at = now(), updated_at = now() where id = $1::uuid`,
        [consumed.userId, consumed.email],
      );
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
  if (typeof result === "string") return link(core, core.pages.error, { error: result });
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
  return { ok: true as const };
}
