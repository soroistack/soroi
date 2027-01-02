import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { GoogleResult } from "~/features/accounts/google-search";
import { hostCookieName, readCookie } from "@soroi/suite/browser-lock";
import { googleUrl } from "~/features/google/server/hosts";
import { saveLogin } from "~/features/google/server/logins";
import { accountLoginUrl } from "~/platform/account-links";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

const ADS_SCOPE = "https://www.googleapis.com/auth/adwords";
const SCOPES = `openid email ${ADS_SCOPE}`;
const COOKIE = hostCookieName(env.BASE_URL, "ads_google");
const TIMEOUT = 15_000;
const PATH = "/api/google/callback";

const base = new URL(env.BASE_URL);
const local = base.hostname.endsWith(".localhost");
const redirectUri = local
  ? `http://localhost:${base.port}${PATH}`
  : `${env.BASE_URL}${PATH}`;

function cookie(value: string, maxAge: number) {
  const secure = env.BASE_URL.startsWith("https:") ? "; Secure" : "";
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

const redirect = (location: string, setCookie?: string) =>
  new Response(null, {
    status: 302,
    headers: { location, ...(setCookie ? { "set-cookie": setCookie } : {}) },
  });

const back = (search: { google: GoogleResult } | { login: string }) =>
  redirect(`/accounts?${new URLSearchParams(search)}`, cookie("", 0));

async function currentWorkspace() {
  if (!(await auth.user())) return null;
  return (await auth.workspaces.current())?.workspace ?? null;
}

export async function startGoogle() {
  const workspace = await currentWorkspace();
  if (!workspace) return redirect(accountLoginUrl("/accounts"));
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET)
    return back({ google: "off" });
  const state = randomBytes(24).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const query = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: SCOPES,
    state,
    access_type: "offline",
    prompt: "consent",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  });
  return redirect(
    googleUrl(`https://accounts.google.com/o/oauth2/v2/auth?${query}`),
    cookie(`${state}.${verifier}.${workspace.id}`, 600),
  );
}

const same = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function finishGoogle(request: Request) {
  const url = new URL(request.url);
  if (local && url.hostname === "localhost")
    return redirect(`${env.BASE_URL}${PATH}${url.search}`);
  const workspace = await currentWorkspace();
  if (!workspace) return redirect(accountLoginUrl("/accounts"));
  const saved = readCookie(request.headers.get("cookie"), COOKIE);
  const [state = "", verifier = "", workspaceId] = saved?.split(".") ?? [];
  if (
    !state ||
    workspaceId !== workspace.id ||
    !same(state, url.searchParams.get("state") ?? "")
  )
    return back({ google: "expired" });
  const code = url.searchParams.get("code");
  if (!code) return back({ google: "denied" });
  try {
    const person = await exchange(code, verifier);
    if (!person) return back({ google: "missing" });
    const login = await saveLogin(db, { workspaceId: workspace.id, ...person });
    return back({ login });
  } catch (error) {
    console.error("Connecting Google Ads failed", error);
    return back({ google: "failed" });
  }
}

async function exchange(code: string, verifier: string) {
  const response = await fetch(
    googleUrl("https://oauth2.googleapis.com/token"),
    {
      method: "POST",
      body: new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID!,
        client_secret: env.GOOGLE_CLIENT_SECRET!,
        code,
        code_verifier: verifier,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
      }),
      signal: AbortSignal.timeout(TIMEOUT),
    },
  );
  if (!response.ok)
    throw new Error(`Google answered ${response.status} to the code.`);
  const token = (await response.json()) as {
    refresh_token?: string;
    scope?: string;
    id_token?: string;
  };
  if (!token.scope?.split(" ").includes(ADS_SCOPE)) return null;
  if (!token.refresh_token || !token.id_token)
    throw new Error("Google gave no refresh token or no identity.");
  const { email } = JSON.parse(
    Buffer.from(token.id_token.split(".")[1] ?? "", "base64url").toString(),
  ) as { email?: string };
  if (!email) throw new Error("Google gave no e-mail address.");
  return { email: email.toLowerCase(), refreshToken: token.refresh_token };
}
