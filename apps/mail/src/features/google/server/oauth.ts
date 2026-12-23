import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Mailbox } from "~/features/mailbox/server/schema";
import type { GoogleAccount } from "~/features/mailbox/server/service";
import { forgetAccessToken } from "~/features/google/server/gmail";
import { googleUrl } from "~/features/google/server/hosts";
import { publish } from "~/features/live/server/live-bus";
import { requestMailbox } from "~/features/mailbox/server/request-mailbox";
import { googleOf, setGoogle } from "~/features/mailbox/server/service";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

// The authorization-code flow of https://developers.google.com/identity/protocols/oauth2/web-server.
const SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send";
const SCOPES = `openid email profile ${SEND_SCOPE}`;
const COOKIE = "mail_google";
const TIMEOUT = 15_000;

export const googleReady = () =>
  Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

const redirectUri = () => `${env.BASE_URL}/api/google/callback`;

function cookie(value: string, maxAge: number) {
  const secure = env.BASE_URL.startsWith("https:") ? "; Secure" : "";
  return `${COOKIE}=${value}; Path=/api/google; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

function back(headers: Headers, result: string) {
  headers.set("location", `/settings?google=${result}`);
  headers.append("set-cookie", cookie("", 0));
  return new Response(null, { status: 302, headers });
}

/** GET /api/google/connect: sends the person to Google's consent page. */
export async function startGoogle(request: Request) {
  const { mailbox, headers } = await requestMailbox(request);
  if (!mailbox || !googleReady())
    return new Response("Not found", { status: 404, headers });
  const state = randomBytes(24).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const query = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: SCOPES,
    state,
    // Without these two Google gives no refresh token on a second connect.
    access_type: "offline",
    prompt: "consent",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  });
  headers.append(
    "set-cookie",
    cookie(`${state}.${verifier}.${mailbox.id}`, 600),
  );
  headers.set(
    "location",
    googleUrl(`https://accounts.google.com/o/oauth2/v2/auth?${query}`),
  );
  return new Response(null, { status: 302, headers });
}

const same = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** GET /api/google/callback: Google sends the person back here with a code. */
export async function finishGoogle(request: Request) {
  const { mailbox, headers } = await requestMailbox(request);
  if (!mailbox) return new Response("Not found", { status: 404, headers });
  const query = new URL(request.url).searchParams;
  const saved = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(
    request.headers.get("cookie") ?? "",
  )?.[1];
  const [state = "", verifier = "", mailboxId = ""] = saved?.split(".") ?? [];
  // The mailbox is checked too: the person may have switched workspaces on another tab.
  if (
    !state ||
    !same(state, query.get("state") ?? "") ||
    mailboxId !== mailbox.id
  )
    return back(headers, "expired");
  const code = query.get("code");
  if (!code) return back(headers, "denied");
  try {
    const account = await exchange(code, verifier);
    if (!account) return back(headers, "missing");
    await setGoogle(db, mailbox, account);
    forgetAccessToken(mailbox);
    publish(mailbox.id, {});
    return back(headers, "connected");
  } catch (error) {
    console.error("Connecting Google failed", error);
    return back(headers, "failed");
  }
}

/** Null when the person did not tick the box for sending. */
async function exchange(
  code: string,
  verifier: string,
): Promise<GoogleAccount | null> {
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
        redirect_uri: redirectUri(),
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
  if (!token.scope?.split(" ").includes(SEND_SCOPE)) return null;
  if (!token.refresh_token || !token.id_token)
    throw new Error("Google gave no refresh token or no identity.");
  // It came straight from Google over TLS, so its signature needs no check.
  const person = JSON.parse(
    Buffer.from(token.id_token.split(".")[1] ?? "", "base64url").toString(),
  ) as { email?: string; name?: string };
  if (!person.email) throw new Error("Google gave no e-mail address.");
  return {
    email: person.email.toLowerCase(),
    name: person.name ?? null,
    refreshToken: token.refresh_token,
  };
}

/** Takes the right to send back, at Google and here. */
export async function disconnectGoogle(box: Mailbox) {
  const account = googleOf(box);
  if (!account) return;
  await setGoogle(db, box, null);
  forgetAccessToken(box);
  publish(box.id, {});
  const answer = await fetch(
    googleUrl("https://oauth2.googleapis.com/revoke"),
    {
      method: "POST",
      body: new URLSearchParams({ token: account.refreshToken }),
      signal: AbortSignal.timeout(TIMEOUT),
    },
  ).catch(() => null);
  // A token that no longer works answers 400. Both ways the person is disconnected here.
  if (!answer?.ok)
    console.warn("Google did not confirm the end of the access.");
}
