import { type Core, type RequestContext, canSignIn, canSignUp, limit, link, normalizeEmail, safeNext } from "../core.js";
import { randomToken, safeEqual, seal, sha256Base64Url, unseal } from "../crypto.js";
import { type AuthError, AuthException } from "../errors.js";
import { finishSignIn, getUser, insertUser, readSession, requireRecent, revokeAccess } from "../sessions.js";
import type { OAuthProviderId } from "../types.js";
import { OAuthError, type Profile, providers } from "./providers.js";

const STATE_SECONDS = 600;

type FlowState = {
  provider: OAuthProviderId;
  state: string;
  verifier: string;
  nonce: string;
  next: string;
  link: boolean;
  expires: number;
};

export const redirectUri = (core: Core, provider: OAuthProviderId) =>
  `${core.origin}${core.basePath}/${provider}/callback`;

const redirect = (to: string) => new Response(null, { status: 302, headers: { location: to } });

// A failed account link goes back to the page that started it, usually the settings page.
function errorRedirect(core: Core, error: AuthError, flow?: FlowState): Response {
  return redirect(link(core, flow?.link ? flow.next : core.pages.error, { error }));
}

export async function startOAuth(core: Core, ctx: RequestContext, provider: OAuthProviderId): Promise<Response> {
  const method = core.oauth.get(provider);
  if (!method) return errorRedirect(core, "method_disabled");
  const params = ctx.url.searchParams;
  const flow: FlowState = {
    provider,
    state: randomToken(),
    verifier: randomToken(48),
    nonce: randomToken(),
    next: safeNext(core, params.get("next"), core.pages.afterSignIn),
    link: params.get("link") === "1",
    expires: Date.now() + STATE_SECONDS * 1000,
  };
  // The flow state lives in an encrypted cookie, so the browser that started the login must finish it.
  ctx.setCookie(core.cookies.oauth, seal(core.keys.state, JSON.stringify(flow)), STATE_SECONDS);
  return redirect(
    providers[provider].authorizeUrl(method, {
      redirectUri: redirectUri(core, provider),
      state: flow.state,
      codeChallenge: sha256Base64Url(flow.verifier),
      nonce: flow.nonce,
    }),
  );
}

function readFlow(core: Core, ctx: RequestContext, provider: OAuthProviderId): FlowState | null {
  const raw = ctx.cookie(core.cookies.oauth);
  ctx.clearCookie(core.cookies.oauth);
  if (!raw) return null;
  const json = unseal(core.keys.state, raw);
  if (!json) return null;
  try {
    const flow = JSON.parse(json) as FlowState;
    if (flow.provider !== provider || flow.expires < Date.now()) return null;
    return flow;
  } catch {
    return null;
  }
}

export async function oauthCallback(core: Core, ctx: RequestContext, provider: OAuthProviderId): Promise<Response> {
  const method = core.oauth.get(provider);
  if (!method) return errorRedirect(core, "method_disabled");
  const params = ctx.url.searchParams;
  const flow = readFlow(core, ctx, provider);
  if (!flow) return errorRedirect(core, "oauth_failed");
  if (params.get("error")) return errorRedirect(core, "oauth_denied", flow);
  const state = params.get("state") ?? "";
  const code = params.get("code");
  if (!code || !safeEqual(state, flow.state)) return errorRedirect(core, "oauth_failed", flow);

  let profile: Profile;
  try {
    await limit(core, `oauth:ip:${ctx.ip}`, 30, 300);
    profile = await providers[provider].exchange(method, {
      code,
      codeVerifier: flow.verifier,
      redirectUri: redirectUri(core, provider),
      nonce: flow.nonce,
    });
  } catch (error) {
    if (error instanceof AuthException) return errorRedirect(core, error.code, flow);
    if (!(error instanceof OAuthError)) throw error;
    console.warn(`[@soroi/auth] ${provider} sign-in failed: ${error.message}`);
    return errorRedirect(core, "oauth_failed", flow);
  }

  try {
    if (flow.link) {
      await linkAccount(core, ctx, profile);
      return redirect(flow.next);
    }
    const userId = await userForProfile(core, profile);
    const step = await finishSignIn(
      core,
      ctx,
      userId,
      provider,
      flow.next,
      profile.email && profile.emailVerified ? normalizeEmail(profile.email) : null,
    );
    return redirect(step.redirectTo);
  } catch (error) {
    if (error instanceof AuthException) return errorRedirect(core, error.code, flow);
    throw error;
  }
}

async function linkAccount(core: Core, ctx: RequestContext, profile: Profile): Promise<void> {
  const current = await readSession(core, ctx);
  if (!current) throw new AuthException("not_signed_in");
  // An unverified user may not own this e-mail; a linked provider would outlive a later claim by the real owner.
  if (!current.user.emailVerified) throw new AuthException("email_not_verified");
  await requireRecent(core, current);
  const [existing] = await core.db.query<{ user_id: string }>(
    `select user_id::text from ${core.s}.accounts where provider = $1 and provider_user_id = $2`,
    [profile.provider, profile.providerUserId],
  );
  if (existing && existing.user_id !== current.user.id) throw new AuthException("account_linked_elsewhere");
  if (!existing) {
    await core.db.query(
      `insert into ${core.s}.accounts (provider, provider_user_id, user_id, email) values ($1, $2, $3::uuid, $4)`,
      [profile.provider, profile.providerUserId, current.user.id, profile.email],
    );
    const user = current.user;
    const provider = profile.provider === "google" ? "Google" : "GitHub";
    core.background(() =>
      core.sendEmail("accountLinked", user.email, { appName: core.appName, email: user.email, name: user.name, provider }),
    );
  }
}

async function userForProfile(core: Core, profile: Profile): Promise<string> {
  const [account] = await core.db.query<{ user_id: string; email: string }>(
    `select a.user_id::text, u.email from ${core.s}.accounts a join ${core.s}.users u on u.id = a.user_id
     where a.provider = $1 and a.provider_user_id = $2`,
    [profile.provider, profile.providerUserId],
  );
  if (account) {
    if (!(await canSignIn(core, account.email))) throw new AuthException("access_denied");
    return account.user_id;
  }
  if (!profile.email || !profile.emailVerified) throw new AuthException("oauth_email_unverified");
  const email = normalizeEmail(profile.email);
  const existing = await getUser(core, core.db, "email", email);
  // An extra e-mail does not open the account by itself, like in a password reset. The owner can connect
  // this provider account while signed in.
  if (existing && existing.email !== email) throw new AuthException("email_taken");
  if (existing) {
    if (!(await canSignIn(core, email))) throw new AuthException("access_denied");
    await core.db.transaction(async (tx) => {
      if (!existing.emailVerified) {
        // Someone signed up with this e-mail and never confirmed it. The provider proves the real owner.
        // Remove every way back in that the earlier sign-up could have set up.
        await tx.query(
          `update ${core.s}.users set email_verified_at = now(), password_hash = null, updated_at = now() where id = $1::uuid`,
          [existing.id],
        );
        await revokeAccess(core, tx, existing.id);
        await tx.query(`delete from ${core.s}.email_tokens where user_id = $1::uuid`, [existing.id]);
        await tx.query(`delete from ${core.s}.accounts where user_id = $1::uuid`, [existing.id]);
        await tx.query(`delete from ${core.s}.two_factor where user_id = $1::uuid`, [existing.id]);
        await tx.query(`delete from ${core.s}.recovery_codes where user_id = $1::uuid`, [existing.id]);
      }
      await tx.query(
        `insert into ${core.s}.accounts (provider, provider_user_id, user_id, email) values ($1, $2, $3::uuid, $4)
         on conflict do nothing`,
        [profile.provider, profile.providerUserId, existing.id, profile.email],
      );
    });
    return existing.id;
  }
  if (!(await canSignUp(core, email))) throw new AuthException("signup_closed");
  const user = await insertUser(core, { email, name: profile.name, image: profile.image, verified: true }, (created, tx) =>
    tx
      .query(`insert into ${core.s}.accounts (provider, provider_user_id, user_id, email) values ($1, $2, $3::uuid, $4)`, [
        profile.provider,
        profile.providerUserId,
        created.id,
        profile.email,
      ])
      .then(() => undefined),
  );
  return user.id;
}
