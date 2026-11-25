import type { OAuthMethod, OAuthProviderId } from "../types.js";

export type Profile = {
  provider: OAuthProviderId;
  providerUserId: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
  image: string | null;
};

type AuthorizeInput = { redirectUri: string; state: string; codeChallenge: string; nonce: string };
type ExchangeInput = { code: string; codeVerifier: string; redirectUri: string; nonce: string };

export type Provider = {
  authorizeUrl(method: OAuthMethod, input: AuthorizeInput): string;
  exchange(method: OAuthMethod, input: ExchangeInput): Promise<Profile>;
};

export class OAuthError extends Error {}

const GOOGLE_ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);

function decodeJwtPayload(jwt: string): Record<string, unknown> {
  const part = jwt.split(".")[1];
  if (!part) throw new OAuthError("id_token is not a JWT");
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
}

async function postForm(url: string, body: Record<string, string>): Promise<Record<string, unknown>> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams(body),
  });
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok || data.error) throw new OAuthError(`token endpoint: ${String(data.error ?? response.status)}`);
  return data;
}

const google: Provider = {
  authorizeUrl(method, { redirectUri, state, codeChallenge, nonce }) {
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.search = new URLSearchParams({
      client_id: method.clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: ["openid", "email", "profile", ...(method.scopes ?? [])].join(" "),
      state,
      nonce,
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
      prompt: method.prompt ?? "select_account",
    }).toString();
    return url.toString();
  },
  async exchange(method, { code, codeVerifier, redirectUri, nonce }) {
    const tokens = await postForm("https://oauth2.googleapis.com/token", {
      client_id: method.clientId,
      client_secret: method.clientSecret,
      code,
      code_verifier: codeVerifier,
      grant_type: "authorization_code",
      redirect_uri: redirectUri,
    });
    if (typeof tokens.id_token !== "string") throw new OAuthError("no id_token");
    // The token came straight from Google's token endpoint over TLS, with our client secret.
    // OIDC Core 3.1.3.7 allows TLS server validation in place of the signature check here.
    // The claims still need checks: they tie the token to this client and this login attempt.
    const claims = decodeJwtPayload(tokens.id_token);
    if (!GOOGLE_ISSUERS.has(String(claims.iss))) throw new OAuthError("wrong issuer");
    const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!audience.includes(method.clientId)) throw new OAuthError("wrong audience");
    if (typeof claims.exp !== "number" || claims.exp * 1000 < Date.now()) throw new OAuthError("expired id_token");
    if (claims.nonce !== nonce) throw new OAuthError("wrong nonce");
    if (typeof claims.sub !== "string" || !claims.sub) throw new OAuthError("no subject");
    return {
      provider: "google",
      providerUserId: claims.sub,
      email: typeof claims.email === "string" ? claims.email : null,
      emailVerified: claims.email_verified === true || claims.email_verified === "true",
      name: typeof claims.name === "string" ? claims.name : null,
      image: typeof claims.picture === "string" ? claims.picture : null,
    };
  },
};

async function githubApi<T>(path: string, accessToken: string): Promise<T> {
  const response = await fetch(`https://api.github.com${path}`, {
    headers: {
      authorization: `Bearer ${accessToken}`,
      accept: "application/vnd.github+json",
      "user-agent": "kaarel-auth",
      "x-github-api-version": "2022-11-28",
    },
  });
  if (!response.ok) throw new OAuthError(`github ${path}: ${response.status}`);
  return (await response.json()) as T;
}

const github: Provider = {
  authorizeUrl(method, { redirectUri, state, codeChallenge }) {
    const url = new URL("https://github.com/login/oauth/authorize");
    url.search = new URLSearchParams({
      client_id: method.clientId,
      redirect_uri: redirectUri,
      scope: ["read:user", "user:email", ...(method.scopes ?? [])].join(" "),
      state,
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
      allow_signup: "true",
    }).toString();
    return url.toString();
  },
  async exchange(method, { code, codeVerifier, redirectUri }) {
    const tokens = await postForm("https://github.com/login/oauth/access_token", {
      client_id: method.clientId,
      client_secret: method.clientSecret,
      code,
      code_verifier: codeVerifier,
      redirect_uri: redirectUri,
    });
    if (typeof tokens.access_token !== "string") throw new OAuthError("no access_token");
    const user = await githubApi<{ id: number; name: string | null; login: string; avatar_url: string | null }>(
      "/user",
      tokens.access_token,
    );
    const emails = await githubApi<{ email: string; primary: boolean; verified: boolean }[]>("/user/emails", tokens.access_token);
    // Only the primary address counts, and only when GitHub verified it.
    const primary = emails.find((entry) => entry.primary);
    return {
      provider: "github",
      providerUserId: String(user.id),
      email: primary?.email ?? null,
      emailVerified: primary?.verified === true,
      name: user.name ?? user.login,
      image: user.avatar_url,
    };
  },
};

export const providers: Record<OAuthProviderId, Provider> = { google, github };
