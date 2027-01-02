import {
  type Core,
  type RequestContext,
  assertSameOrigin,
  canSignIn,
  canSignUp,
  consumeEmailToken,
  hit,
  issueEmailToken,
  limit,
  limitIp,
  link,
  normalizeEmail,
  over,
  requireEmail,
  safeNext,
  validEmail,
} from "./core.js";
import { hmac, randomToken } from "./crypto.js";
import { AuthException } from "./errors.js";
import { burnVerifyTime, hashPassword, needsRehash, verifyPassword } from "./password-hash.js";
import { finishSignIn, getUser, insertUser, revokeAccess } from "./sessions.js";
import type { PasswordMethod, User } from "./types.js";

const MAX_PASSWORD = 256;
const VERIFY_SECONDS = 24 * 3600;
const RESET_SECONDS = 3600;
const SIGNIN_FAILURES = 10;
const SIGNIN_WINDOW = 900;

export function passwordMethod(core: Core): PasswordMethod {
  if (!core.password) throw new AuthException("method_disabled");
  return core.password;
}

export function checkPassword(core: Core, password: unknown): string {
  const method = passwordMethod(core);
  if (typeof password !== "string") throw new AuthException("invalid_input");
  if (password.length > MAX_PASSWORD) throw new AuthException("password_too_long");
  if (password.length < method.minLength) throw new AuthException("weak_password");
  return password;
}

function checkEmail(email: unknown): string {
  if (typeof email !== "string") throw new AuthException("invalid_input");
  const normalized = normalizeEmail(email);
  if (!validEmail(normalized)) throw new AuthException("invalid_email");
  return normalized;
}

/** `next` is where the browser that signed up goes once the link signs it in, e.g. back to an invite. */
export const verifyLink = (core: Core, token: string, next?: string) =>
  link(core, `${core.basePath}/verify`, next ? { token, next } : { token });

/** The hash stored with a verification link. Only the browser holding the cookie gets signed in by that link. */
export const browserHash = (core: Core, value: string) => hmac(core.keys.browser, value);

function pendingBrowser(core: Core, ctx: RequestContext): string {
  const value = ctx.cookie(core.cookies.pending) ?? randomToken();
  ctx.setCookie(core.cookies.pending, value, VERIFY_SECONDS);
  return browserHash(core, value);
}

/** Issues the link now and sends it in the background, so the answer time does not depend on the e-mail provider. */
async function sendVerification(core: Core, user: Pick<User, "id" | "email" | "name">, browser: string | null, next?: string): Promise<void> {
  const token = await issueEmailToken(core, core.db, "verify_email", user.id, user.email, VERIFY_SECONDS, { browser });
  core.background(() =>
    core.sendEmail("verifyEmail", user.email, { appName: core.appName, url: verifyLink(core, token, next), email: user.email, name: user.name }),
  );
}

export type SignUpInput = { email: string; password: string; name?: string; next?: string };

export async function signUp(core: Core, ctx: RequestContext, input: SignUpInput) {
  assertSameOrigin(core, ctx);
  const method = passwordMethod(core);
  if (method.verifyEmail) requireEmail(core);
  const email = checkEmail(input?.email);
  const password = checkPassword(core, input?.password);
  const name = typeof input?.name === "string" ? input.name.trim().slice(0, 200) || null : null;
  await limitIp(core, ctx, "signup", 10, 3600);
  if (!(await canSignUp(core, email))) throw new AuthException("signup_closed");

  const existing = await getUser(core, core.db, "email", email);
  if (existing) {
    if (!method.verifyEmail) throw new AuthException("email_taken");
    // With e-mail verification on, the answer looks the same for new and existing e-mails, and takes as long:
    // the owner gets a note instead, and the hash runs anyway.
    await hashPassword(password);
    pendingBrowser(core, ctx);
    if (await hit(core, `account-exists:${email}`, 3, 3600)) {
      core.background(() =>
        core.sendEmail("accountExists", email, { appName: core.appName, url: link(core, core.pages.signIn), email, name: existing.name }),
      );
    }
    return { ok: true as const, next: "verify_email" as const };
  }

  const user = await insertUser(core, { email, name, passwordHash: await hashPassword(password), verified: false });
  if (method.verifyEmail) {
    const next = safeNext(core, typeof input?.next === "string" ? input.next : null, "") || undefined;
    await sendVerification(core, user, pendingBrowser(core, ctx), next);
    return { ok: true as const, next: "verify_email" as const };
  }
  const step = await finishSignIn(core, ctx, user.id, "password");
  return { ok: true as const, next: step.next };
}

export type SignInInput = { email: string; password: string; next?: string };

export async function signIn(core: Core, ctx: RequestContext, input: SignInInput) {
  assertSameOrigin(core, ctx);
  const method = passwordMethod(core);
  const email = checkEmail(input?.email);
  if (typeof input?.password !== "string" || input.password.length > MAX_PASSWORD) {
    throw new AuthException("invalid_credentials");
  }
  await limitIp(core, ctx, "signin", 50, SIGNIN_WINDOW);
  // Only failures count per e-mail, so the owner can still sign in while someone else guesses.
  const failureKey = `signin-failures:${email}`;
  if (await over(core, failureKey, SIGNIN_FAILURES, SIGNIN_WINDOW)) throw new AuthException("rate_limited");

  const user = await getUser(core, core.db, "email", email);
  let valid = false;
  if (user?.passwordHash) {
    valid = await verifyPassword(user.passwordHash, input.password);
    if (!valid && method.legacyVerify && !user.passwordHash.startsWith("$argon2")) {
      valid = await method.legacyVerify(user.passwordHash, input.password);
    }
  } else {
    await burnVerifyTime(input.password);
  }
  if (!user || !valid) {
    await hit(core, failureKey, SIGNIN_FAILURES, SIGNIN_WINDOW);
    throw new AuthException("invalid_credentials");
  }

  if (needsRehash(user.passwordHash!)) {
    await core.db.query(`update ${core.s}.users set password_hash = $2, updated_at = now() where id = $1::uuid`, [
      user.id,
      await hashPassword(input.password),
    ]);
  }
  if (!(await canSignIn(core, user.email))) throw new AuthException("access_denied");
  if (method.verifyEmail && !user.emailVerified) {
    requireEmail(core);
    const browser = pendingBrowser(core, ctx);
    if (await hit(core, `verify-resend:${email}`, 3, 3600)) await sendVerification(core, user, browser);
    throw new AuthException("email_not_verified");
  }
  const step = await finishSignIn(core, ctx, user.id, "password", input.next);
  return { ok: true as const, next: step.next, redirectTo: step.redirectTo };
}

/**
 * Always answers ok, and in the same time, so it does not show which e-mails have accounts.
 * The link goes to the main e-mail also when the user typed an extra one: a company that takes back
 * an address must not get into the person's account.
 */
export async function requestReset(core: Core, ctx: RequestContext, input: { email: string }) {
  assertSameOrigin(core, ctx);
  passwordMethod(core);
  requireEmail(core);
  const email = checkEmail(input?.email);
  await limitIp(core, ctx, "reset", 20, 3600);
  core.background(async () => {
    const user = await getUser(core, core.db, "email", email);
    if (!user || !(await hit(core, `reset:email:${user.email}`, 3, 3600))) return;
    // Older links stay valid, so a stranger who asks for resets cannot cancel the owner's link.
    const token = await issueEmailToken(core, core.db, "reset_password", user.id, user.email, RESET_SECONDS, { replace: false });
    await core.sendEmail("resetPassword", user.email, {
      appName: core.appName,
      url: link(core, core.pages.resetPassword, { token }),
      email: user.email,
      name: user.name,
    });
  });
  return { ok: true as const };
}

/** Sets the new password and ends every session, API token and pending e-mail change. The user signs in again. */
export async function resetPassword(core: Core, ctx: RequestContext, input: { token: string; password: string }) {
  assertSameOrigin(core, ctx);
  const password = checkPassword(core, input?.password);
  await limitIp(core, ctx, "reset-use", 20, 3600);
  const hash = await hashPassword(password);
  const changed = await core.db.transaction(async (tx) => {
    const token = await consumeEmailToken(core, tx, ["reset_password"], String(input?.token ?? ""));
    if (typeof token === "string") throw new AuthException(token);
    // The link reached this inbox, so the e-mail is proven too. A link to a former main e-mail no longer works.
    const [user] = await tx.query<{ email: string; name: string | null }>(
      `update ${core.s}.users set password_hash = $2, email_verified_at = coalesce(email_verified_at, now()), updated_at = now()
       where id = $1::uuid and email = $3 returning email, name`,
      [token.userId, hash, token.email],
    );
    if (!user) throw new AuthException("invalid_token");
    await tx.query(`delete from ${core.s}.email_tokens where user_id = $1::uuid and kind = 'reset_password'`, [token.userId]);
    await revokeAccess(core, tx, token.userId);
    return user;
  });
  core.background(() => core.sendEmail("passwordChanged", changed.email, { appName: core.appName, email: changed.email, name: changed.name }));
  return { ok: true as const };
}

export async function resendVerification(core: Core, ctx: RequestContext, input: { email: string }) {
  assertSameOrigin(core, ctx);
  passwordMethod(core);
  requireEmail(core);
  const email = checkEmail(input?.email);
  await limitIp(core, ctx, "verify-resend", 20, 3600);
  const browser = pendingBrowser(core, ctx);
  core.background(async () => {
    const user = await getUser(core, core.db, "email", email);
    if (user && !user.emailVerified && (await hit(core, `verify-resend:${email}`, 3, 3600))) {
      // Without the password, only the browser that signed up keeps its password through the link.
      const [pending] = await core.db.query<{ browser: string | null }>(
        `select browser from ${core.s}.email_tokens where user_id = $1::uuid and kind = 'verify_email'`,
        [user.id],
      );
      await sendVerification(core, user, pending?.browser === browser ? browser : null);
    }
  });
  return { ok: true as const };
}

export { checkEmail };
