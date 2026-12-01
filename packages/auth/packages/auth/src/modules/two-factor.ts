import { createHmac, randomBytes } from "node:crypto";
import { type Core, type RequestContext, assertSameOrigin, limit } from "../core.js";
import { base32Decode, base32Encode, hmac, seal, sha256, unseal } from "../crypto.js";
import type { Db } from "../db.js";
import { AuthException } from "../errors.js";
import { createSession, deleteUserSessions, requireRecent, requireSession } from "../sessions.js";
import type { SignInMethod } from "../types.js";

const PERIOD = 30;
const DIGITS = 6;
const RECOVERY_CODES = 10;
const MAX_ATTEMPTS = 5;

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

/** Codes from the step before and after count too, for clock drift. Each code works once. */
async function useTotp(core: Core, db: Db, userId: string, secret: Buffer, code: string): Promise<boolean> {
  if (!/^\d{6}$/.test(code)) return false;
  const now = currentCounter();
  for (const counter of [now - 1, now, now + 1]) {
    if (totpCode(secret, counter) !== code) continue;
    const [row] = await db.query(
      `update ${core.s}.two_factor set last_counter = $2 where user_id = $1::uuid and last_counter < $2 returning 1`,
      [userId, counter],
    );
    return !!row;
  }
  return false;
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

async function checkCode(core: Core, userId: string, code: unknown): Promise<boolean> {
  if (typeof code !== "string") return false;
  const secret = await loadSecret(core, userId, true);
  if (!secret) throw new AuthException("two_factor_not_enabled");
  return (await useTotp(core, core.db, userId, secret, code.trim())) || (await useRecoveryCode(core, core.db, userId, code));
}

/** Checks a code outside the settings, for a re-authentication. */
export async function confirm(core: Core, userId: string, code: unknown): Promise<void> {
  await limit(core, `2fa:${userId}`, 10, 900);
  if (!(await checkCode(core, userId, code))) throw new AuthException("invalid_code");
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

/** Starts the setup. Show `uri` as a QR code; 2FA turns on only after `enable` gets a valid code. */
export async function setup(core: Core, ctx: RequestContext, input: { password?: string } = {}) {
  const current = await signedInUser(core, ctx);
  const { user } = current;
  // An attacker with a stolen session could otherwise add their own authenticator and lock the owner out.
  await requireRecent(core, current, input?.password);
  if (await loadSecret(core, user.id, true)) throw new AuthException("two_factor_already_enabled");
  const secret = base32Encode(randomBytes(20));
  await core.db.query(
    `insert into ${core.s}.two_factor (user_id, secret) values ($1::uuid, $2)
     on conflict (user_id) do update set secret = excluded.secret, last_counter = 0, enabled_at = null`,
    [user.id, seal(core.keys.totp, secret)],
  );
  const label = encodeURIComponent(`${core.twoFactorIssuer}:${user.email}`);
  const issuer = encodeURIComponent(core.twoFactorIssuer);
  return {
    ok: true as const,
    secret,
    uri: `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=${DIGITS}&period=${PERIOD}`,
  };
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
  return { ok: true as const, recoveryCodes };
}

export async function disable(core: Core, ctx: RequestContext, input: { code: string }) {
  const { user } = await signedInUser(core, ctx);
  if (!(await checkCode(core, user.id, input?.code))) throw new AuthException("invalid_code");
  await core.db.transaction(async (tx) => {
    await tx.query(`delete from ${core.s}.two_factor where user_id = $1::uuid`, [user.id]);
    await tx.query(`delete from ${core.s}.recovery_codes where user_id = $1::uuid`, [user.id]);
  });
  return { ok: true as const };
}

export async function regenerateRecoveryCodes(core: Core, ctx: RequestContext, input: { code: string }) {
  const { user } = await signedInUser(core, ctx);
  if (!(await checkCode(core, user.id, input?.code))) throw new AuthException("invalid_code");
  return { ok: true as const, recoveryCodes: await newRecoveryCodes(core, core.db, user.id) };
}

/** The second sign-in step. Reads the challenge cookie that the first step set. */
export async function verify(core: Core, ctx: RequestContext, input: { code: string }) {
  enabledGuard(core);
  assertSameOrigin(core, ctx);
  const token = ctx.cookie(core.cookies.challenge);
  if (!token) throw new AuthException("challenge_expired");
  const id = sha256(token);
  // Count the attempt before the check, so parallel guesses cannot skip the limit.
  const [challenge] = await core.db.query<{ user_id: string; method: SignInMethod; provider_email: string | null; next: string | null; attempts: number; expired: boolean }>(
    `update ${core.s}.challenges set attempts = attempts + 1 where id = $1
     returning user_id::text, method, provider_email, next, attempts, expires_at < now() as expired`,
    [id],
  );
  if (!challenge || challenge.expired || challenge.attempts > MAX_ATTEMPTS) {
    if (challenge) await core.db.query(`delete from ${core.s}.challenges where id = $1`, [id]);
    ctx.clearCookie(core.cookies.challenge);
    throw new AuthException("challenge_expired");
  }
  // Each new sign-in makes a new challenge, so the per-user limit is what bounds guessing.
  await limit(core, `2fa-verify:${challenge.user_id}`, 10, 900);
  await limit(core, `2fa-verify-day:${challenge.user_id}`, 30, 86_400);
  if (!(await checkCode(core, challenge.user_id, input?.code))) throw new AuthException("invalid_code");
  await core.db.query(`delete from ${core.s}.challenges where id = $1`, [id]);
  ctx.clearCookie(core.cookies.challenge);
  await createSession(core, ctx, challenge.user_id, challenge.method, challenge.provider_email);
  return { ok: true as const, redirectTo: challenge.next ?? core.pages.afterSignIn };
}
