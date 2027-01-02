import { createHmac, randomBytes } from "node:crypto";
import { type Core, type RequestContext, alertUser, assertSameOrigin, hit, limit } from "../core.js";
import { base32Decode, base32Encode, hmac, seal, sha256, unseal } from "../crypto.js";
import type { Db } from "../db.js";
import { AuthException } from "../errors.js";
import { createSession, deleteUserSessions, getUser, requireRecent, requireSession } from "../sessions.js";
import type { SignInMethod } from "../types.js";

const PERIOD = 30;
const DIGITS = 6;
const RECOVERY_CODES = 10;
const MAX_ATTEMPTS = 5;
const ALERT_ATTEMPT = 3;

export function totpCode(secret: Buffer, counter: number, digits = DIGITS, algorithm = "sha1"): string {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac(algorithm, secret).update(message).digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const binary =
    ((digest[offset]! & 0x7f) << 24) | (digest[offset + 1]! << 16) | (digest[offset + 2]! << 8) | digest[offset + 3]!;
  return String(binary % 10 ** digits).padStart(digits, "0");
}

const currentCounter = () => Math.floor(Date.now() / 1000 / PERIOD);

function enabledGuard(core: Core) {
  if (!core.modules.twoFactor) throw new AuthException("method_disabled");
}

/** Codes from the step before and after count too, for clock drift. */
function counterOf(secret: Buffer, code: string): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const now = currentCounter();
  return [now - 1, now, now + 1].find((counter) => totpCode(secret, counter) === code) ?? null;
}

/** Each code works once. */
async function useTotp(core: Core, db: Db, userId: string, secret: Buffer, code: string): Promise<boolean> {
  const counter = counterOf(secret, code);
  if (counter === null) return false;
  const [row] = await db.query(
    `update ${core.s}.two_factor set last_counter = $2 where user_id = $1::uuid and last_counter < $2 returning 1`,
    [userId, counter],
  );
  return !!row;
}

const normalizeRecovery = (code: string) => code.toUpperCase().replace(/[^A-Z2-7]/g, "");
// Keyed with the app secret: 50-bit codes are too short to resist brute force on a plain hash.
const recoveryId = (core: Core, userId: string, code: string) => hmac(core.keys.recovery, `${userId}:${normalizeRecovery(code)}`);

async function useRecoveryCode(core: Core, db: Db, userId: string, code: string): Promise<boolean> {
  if (normalizeRecovery(code).length !== 10) return false;
  const [row] = await db.query(
    `update ${core.s}.recovery_codes set used_at = now() where id = $1 and user_id = $2::uuid and used_at is null returning 1`,
    [recoveryId(core, userId, code), userId],
  );
  return !!row;
}

async function loadSecret(core: Core, userId: string, enabled: boolean): Promise<Buffer | null> {
  const [row] = await core.db.query<{ secret: string }>(
    `select secret from ${core.s}.two_factor where user_id = $1::uuid and (enabled_at is not null) = $2`,
    [userId, enabled],
  );
  const base32 = row ? unseal(core.keys.totp, row.secret) : null;
  return base32 ? base32Decode(base32) : null;
}

async function checkCode(core: Core, ctx: RequestContext, userId: string, code: unknown): Promise<void> {
  if (typeof code !== "string") throw new AuthException("invalid_code");
  const secret = await loadSecret(core, userId, true);
  if (!secret) throw new AuthException("two_factor_not_enabled");
  if (await useTotp(core, core.db, userId, secret, code.trim())) return;
  if (!(await useRecoveryCode(core, core.db, userId, code))) throw new AuthException("invalid_code");
  const user = await getUser(core, core.db, "id", userId);
  if (user) alertUser(core, ctx, user, "recovery_code_used");
}

/** Checks a code outside the settings, for a re-authentication. */
export async function confirm(core: Core, ctx: RequestContext, userId: string, code: unknown): Promise<void> {
  await limit(core, `2fa:${userId}`, 10, 900);
  await checkCode(core, ctx, userId, code);
}

async function newRecoveryCodes(core: Core, db: Db, userId: string): Promise<string[]> {
  const codes = Array.from({ length: RECOVERY_CODES }, () => {
    const raw = base32Encode(randomBytes(7)).slice(0, 10);
    return `${raw.slice(0, 5)}-${raw.slice(5)}`;
  });
  await db.query(`delete from ${core.s}.recovery_codes where user_id = $1::uuid`, [userId]);
  for (const code of codes) {
    await db.query(`insert into ${core.s}.recovery_codes (id, user_id) values ($1, $2::uuid)`, [recoveryId(core, userId, code), userId]);
  }
  return codes;
}

async function signedInUser(core: Core, ctx: RequestContext) {
  enabledGuard(core);
  assertSameOrigin(core, ctx);
  const current = await requireSession(core, ctx);
  if (current.session.method === "token") throw new AuthException("forbidden");
  await limit(core, `2fa:${current.user.id}`, 10, 900);
  return current;
}

export async function status(core: Core, ctx: RequestContext) {
  enabledGuard(core);
  const { user } = await requireSession(core, ctx);
  const [row] = await core.db.query<{ enabled: boolean; left: number }>(
    `select t.enabled_at is not null as enabled,
       (select count(*)::int from ${core.s}.recovery_codes r where r.user_id = t.user_id and r.used_at is null) as left
     from ${core.s}.two_factor t where t.user_id = $1::uuid`,
    [user.id],
  );
  return { enabled: !!row?.enabled, recoveryCodesLeft: row?.enabled ? Number(row.left) : 0 };
}

function authenticatorKey(core: Core, email: string, secret: string) {
  const label = encodeURIComponent(`${core.twoFactorIssuer}:${email}`);
  const issuer = encodeURIComponent(core.twoFactorIssuer);
  return {
    ok: true as const,
    secret,
    uri: `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=${DIGITS}&period=${PERIOD}`,
  };
}

async function saveNewSecret(core: Core, user: { id: string; email: string }) {
  const secret = base32Encode(randomBytes(20));
  const [saved] = await core.db.query(
    `insert into ${core.s}.two_factor as t (user_id, secret) values ($1::uuid, $2)
     on conflict (user_id) do update set secret = excluded.secret, last_counter = 0 where t.enabled_at is null returning 1`,
    [user.id, seal(core.keys.totp, secret)],
  );
  if (!saved) throw new AuthException("two_factor_already_enabled");
  return authenticatorKey(core, user.email, secret);
}

/** Starts the setup. Show `uri` as a QR code; 2FA turns on only after `enable` gets a valid code. */
export async function setup(core: Core, ctx: RequestContext, input: { password?: string } = {}) {
  const current = await signedInUser(core, ctx);
  // An attacker with a stolen session could otherwise add their own authenticator and lock the owner out.
  await requireRecent(core, current, input?.password);
  return saveNewSecret(core, current.user);
}

export async function startMove(core: Core, ctx: RequestContext, input: { code: string }) {
  const { user } = await signedInUser(core, ctx);
  await checkCode(core, ctx, user.id, input?.code);
  const secret = base32Encode(randomBytes(20));
  await core.db.query(`update ${core.s}.two_factor set next_secret = $2 where user_id = $1::uuid`, [user.id, seal(core.keys.totp, secret)]);
  return authenticatorKey(core, user.email, secret);
}

export async function finishMove(core: Core, ctx: RequestContext, input: { code: string }) {
  const { user, session } = await signedInUser(core, ctx);
  const [row] = await core.db.query<{ next_secret: string | null }>(
    `select next_secret from ${core.s}.two_factor where user_id = $1::uuid and enabled_at is not null`,
    [user.id],
  );
  const base32 = row?.next_secret ? unseal(core.keys.totp, row.next_secret) : null;
  if (!base32) throw new AuthException("two_factor_not_enabled");
  const counter = typeof input?.code === "string" ? counterOf(base32Decode(base32), input.code.trim()) : null;
  if (counter === null) throw new AuthException("invalid_code");
  const recoveryCodes = await core.db.transaction(async (tx) => {
    await tx.query(
      `update ${core.s}.two_factor set secret = next_secret, next_secret = null, last_counter = $2 where user_id = $1::uuid`,
      [user.id, counter],
    );
    await deleteUserSessions(core, tx, user.id, session.id);
    return newRecoveryCodes(core, tx, user.id);
  });
  alertUser(core, ctx, user, "two_factor_moved");
  return { ok: true as const, recoveryCodes };
}

/** Returns the recovery codes once. Other sessions are signed out. */
export async function enable(core: Core, ctx: RequestContext, input: { code: string }) {
  const { user, session } = await signedInUser(core, ctx);
  const secret = await loadSecret(core, user.id, false);
  if (!secret) throw new AuthException(await loadSecret(core, user.id, true) ? "two_factor_already_enabled" : "two_factor_not_enabled");
  if (typeof input?.code !== "string" || !(await useTotp(core, core.db, user.id, secret, input.code.trim()))) {
    throw new AuthException("invalid_code");
  }
  const recoveryCodes = await core.db.transaction(async (tx) => {
    await tx.query(`update ${core.s}.two_factor set enabled_at = now() where user_id = $1::uuid`, [user.id]);
    await deleteUserSessions(core, tx, user.id, session.id);
    return newRecoveryCodes(core, tx, user.id);
  });
  alertUser(core, ctx, user, "two_factor_on");
  return { ok: true as const, recoveryCodes };
}

export async function disable(core: Core, ctx: RequestContext, input: { code: string }) {
  if (core.twoFactorRequired) throw new AuthException("two_factor_required");
  const { user } = await signedInUser(core, ctx);
  await checkCode(core, ctx, user.id, input?.code);
  await core.db.transaction(async (tx) => {
    await tx.query(`delete from ${core.s}.two_factor where user_id = $1::uuid`, [user.id]);
    await tx.query(`delete from ${core.s}.recovery_codes where user_id = $1::uuid`, [user.id]);
  });
  alertUser(core, ctx, user, "two_factor_off");
  return { ok: true as const };
}

export async function regenerateRecoveryCodes(core: Core, ctx: RequestContext, input: { code: string }) {
  const { user } = await signedInUser(core, ctx);
  await checkCode(core, ctx, user.id, input?.code);
  const recoveryCodes = await newRecoveryCodes(core, core.db, user.id);
  alertUser(core, ctx, user, "recovery_codes_changed");
  return { ok: true as const, recoveryCodes };
}

type Challenge = { id: string; userId: string; method: SignInMethod; providerEmail: string | null; next: string | null; attempts: number };

/** Counts the attempt before the code is checked, so parallel guesses cannot skip the limit. */
async function takeAttempt(core: Core, ctx: RequestContext): Promise<Challenge> {
  const token = ctx.cookie(core.cookies.challenge);
  if (!token) throw new AuthException("challenge_expired");
  const id = sha256(token);
  const [row] = await core.db.query<{ user_id: string; method: SignInMethod; provider_email: string | null; next: string | null; attempts: number; expired: boolean }>(
    `update ${core.s}.challenges set attempts = attempts + 1 where id = $1
     returning user_id::text, method, provider_email, next, attempts, expires_at < now() as expired`,
    [id],
  );
  if (!row || row.expired || row.attempts > MAX_ATTEMPTS) {
    if (row) await core.db.query(`delete from ${core.s}.challenges where id = $1`, [id]);
    ctx.clearCookie(core.cookies.challenge);
    throw new AuthException("challenge_expired");
  }
  // Each new sign-in makes a new challenge, so the per-user limit is what bounds guessing.
  await limit(core, `2fa-verify:${row.user_id}`, 10, 900);
  await limit(core, `2fa-verify-day:${row.user_id}`, 30, 86_400);
  return { id, userId: row.user_id, method: row.method, providerEmail: row.provider_email, next: row.next, attempts: row.attempts };
}

async function finishChallenge(core: Core, ctx: RequestContext, challenge: Challenge): Promise<string> {
  const [open] = await core.db.query(`delete from ${core.s}.challenges where id = $1 returning 1`, [challenge.id]);
  ctx.clearCookie(core.cookies.challenge);
  if (!open) throw new AuthException("challenge_expired");
  await createSession(core, ctx, challenge.userId, challenge.method, challenge.providerEmail);
  return challenge.next ?? core.pages.afterSignIn;
}

/** The second sign-in step. Reads the challenge cookie that the first step set. */
export async function verify(core: Core, ctx: RequestContext, input: { code: string }) {
  enabledGuard(core);
  assertSameOrigin(core, ctx);
  const challenge = await takeAttempt(core, ctx);
  try {
    await checkCode(core, ctx, challenge.userId, input?.code);
  } catch (error) {
    if (challenge.attempts === ALERT_ATTEMPT && (await hit(core, `wrong-codes-alert:${challenge.userId}`, 1, 3600))) {
      const user = await getUser(core, core.db, "id", challenge.userId);
      if (user) alertUser(core, ctx, user, "wrong_codes");
    }
    throw error;
  }
  return { ok: true as const, redirectTo: await finishChallenge(core, ctx, challenge) };
}

export async function startEnrolment(core: Core, ctx: RequestContext) {
  enabledGuard(core);
  assertSameOrigin(core, ctx);
  const token = ctx.cookie(core.cookies.challenge);
  const [row] = token
    ? await core.db.query<{ user_id: string }>(`select user_id::text from ${core.s}.challenges where id = $1 and expires_at > now()`, [sha256(token)])
    : [];
  const user = row ? await getUser(core, core.db, "id", row.user_id) : null;
  if (!user) {
    ctx.clearCookie(core.cookies.challenge);
    throw new AuthException("challenge_expired");
  }
  await limit(core, `2fa-enrol:${user.id}`, 20, 900);
  return saveNewSecret(core, user);
}

export async function finishEnrolment(core: Core, ctx: RequestContext, input: { code: string }) {
  enabledGuard(core);
  assertSameOrigin(core, ctx);
  const challenge = await takeAttempt(core, ctx);
  const secret = await loadSecret(core, challenge.userId, false);
  if (!secret) throw new AuthException(await loadSecret(core, challenge.userId, true) ? "two_factor_already_enabled" : "two_factor_not_enabled");
  if (typeof input?.code !== "string" || !(await useTotp(core, core.db, challenge.userId, secret, input.code.trim()))) {
    throw new AuthException("invalid_code");
  }
  const recoveryCodes = await core.db.transaction(async (tx) => {
    const [on] = await tx.query(
      `update ${core.s}.two_factor set enabled_at = now() where user_id = $1::uuid and enabled_at is null returning 1`,
      [challenge.userId],
    );
    if (!on) throw new AuthException("two_factor_already_enabled");
    await deleteUserSessions(core, tx, challenge.userId);
    return newRecoveryCodes(core, tx, challenge.userId);
  });
  const redirectTo = await finishChallenge(core, ctx, challenge);
  const user = await getUser(core, core.db, "id", challenge.userId);
  if (user) alertUser(core, ctx, user, "two_factor_on");
  return { ok: true as const, recoveryCodes, redirectTo };
}
