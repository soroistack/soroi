import type { GenericOAuthConfig } from "better-auth/plugins/generic-oauth";
import { APIError } from "better-auth/api";
import { eq, sql } from "drizzle-orm";
import {
  usernameFromClaims,
  validUsername,
} from "~/features/accounts/accounts";
import { user } from "~/features/accounts/server/auth-schema";
import { namespaces } from "~/features/repos/server/schema";
import { db } from "~/platform/db";
import { env, suiteMode } from "~/platform/env";
import { outboundFetch } from "~/platform/outbound-fetch";

// Logins with OpenID Connect through better-auth's generic OAuth plugin. Provider IDs match the Go
// server: "sso" for --oidc-*, "google" and "proton" (SimpleLogin, which Proton accounts sign in to).

export interface LoginProvider {
  id: "sso" | "google" | "proton";
  name: string;
  issuer: string;
  clientId: string;
  clientSecret: string;
  // A company's own login server decides who may log in, so it always creates accounts. Public
  // providers follow the sign-up setting.
  ownSignups: boolean;
}

// Suite mode has no own logins: Soroi Account signs people in.
function configured(): LoginProvider[] {
  const out: LoginProvider[] = [];
  if (suiteMode) return out;
  if (env.PLAINGIT_GOOGLE_CLIENT_ID)
    out.push({
      id: "google",
      name: "Google",
      issuer: "https://accounts.google.com",
      clientId: env.PLAINGIT_GOOGLE_CLIENT_ID,
      clientSecret: env.PLAINGIT_GOOGLE_CLIENT_SECRET,
      ownSignups: false,
    });
  if (env.PLAINGIT_PROTON_CLIENT_ID)
    out.push({
      id: "proton",
      name: "Proton",
      issuer: "https://app.simplelogin.io",
      clientId: env.PLAINGIT_PROTON_CLIENT_ID,
      clientSecret: env.PLAINGIT_PROTON_CLIENT_SECRET,
      ownSignups: false,
    });
  if (env.PLAINGIT_OIDC_ISSUER)
    out.push({
      id: "sso",
      name: env.PLAINGIT_OIDC_NAME || "SSO",
      issuer: env.PLAINGIT_OIDC_ISSUER.replace(/\/+$/, ""),
      clientId: env.PLAINGIT_OIDC_CLIENT_ID,
      clientSecret: env.PLAINGIT_OIDC_CLIENT_SECRET,
      ownSignups: true,
    });
  return out;
}

export const loginProviders = configured();

export const providerById = (id: string) =>
  loginProviders.find((p) => p.id === id);

interface Discovery {
  pkce: boolean;
  postAuth: boolean;
}

const discovered = new Map<string, Discovery>();

const strings = (v: unknown) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

// Reads the provider's discovery document once. The issuer check stops a wrong or spoofed document.
// A failed read is tried again on the next login.
export async function discover(p: LoginProvider) {
  const known = discovered.get(p.id);
  if (known) return known;
  const res = await outboundFetch(
    `${p.issuer}/.well-known/openid-configuration`,
    {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(15_000),
    },
  );
  if (!res.ok) throw new Error(`oidc discovery answered ${res.status}`);
  const doc = (await res.json()) as Record<string, unknown>;
  const issuer = typeof doc.issuer === "string" ? doc.issuer : "";
  if (issuer.replace(/\/+$/, "") !== p.issuer)
    throw new Error(`oidc discovery issuer ${issuer} is not ${p.issuer}`);
  if (
    !doc.authorization_endpoint ||
    !doc.token_endpoint ||
    !doc.userinfo_endpoint
  )
    throw new Error("oidc provider does not list its endpoints");
  const auth = strings(doc.token_endpoint_auth_methods_supported);
  const d = {
    // Some providers, like SimpleLogin, do not list S256 and get no PKCE.
    pkce: strings(doc.code_challenge_methods_supported).includes("S256"),
    postAuth:
      auth.length > 0 &&
      !auth.includes("client_secret_basic") &&
      auth.includes("client_secret_post"),
  };
  discovered.set(p.id, d);
  return d;
}

async function usernameTaken(name: string) {
  const [ns] = await db
    .select({ id: namespaces.id })
    .from(namespaces)
    .where(eq(sql`lower(${namespaces.slug})`, name))
    .limit(1);
  if (ns) return true;
  const [u] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.username, name))
    .limit(1);
  return !!u;
}

async function freeUsername(base: string) {
  for (let i = 1; i <= 50; i++) {
    const name = i === 1 ? base : `${base}-${i}`;
    if (validUsername(name) && !(await usernameTaken(name))) return name;
  }
  throw new APIError("BAD_REQUEST", { message: "no_free_username" });
}

// The account fields from the provider's userinfo. Without a verified email the account gets a
// placeholder address, so the login never takes over an account that has that email.
function profileMapper(p: LoginProvider) {
  const host = new URL(p.issuer).hostname;
  return async (profile: Record<string, unknown>) => {
    const id = profile.sub ?? profile.id;
    const sub =
      typeof id === "string" || typeof id === "number" ? String(id) : "";
    const email = typeof profile.email === "string" ? profile.email : "";
    const verified =
      profile.email_verified === true || profile.email_verified === "true";
    const preferred =
      typeof profile.preferred_username === "string"
        ? profile.preferred_username
        : "";
    const username = await freeUsername(usernameFromClaims(preferred, email));
    return {
      id: sub,
      email: email && verified ? email : `${sub}@${host}`,
      emailVerified: email !== "" && verified,
      name: username,
      username,
    };
  };
}

// The plugin reads pkce and authentication on each login, so the getters follow the discovery
// document that discover() read before the login started.
export const oauthConfigs: GenericOAuthConfig[] = loginProviders.map((p) => ({
  providerId: p.id,
  discoveryUrl: `${p.issuer}/.well-known/openid-configuration`,
  clientId: p.clientId,
  clientSecret: p.clientSecret,
  scopes: ["openid", "email", "profile"],
  get pkce() {
    return discovered.get(p.id)?.pkce ?? false;
  },
  get authentication() {
    return discovered.get(p.id)?.postAuth
      ? ("post" as const)
      : ("basic" as const);
  },
  mapProfileToUser: profileMapper(p),
}));
