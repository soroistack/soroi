import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Mailbox } from "~/features/mailbox/server/schema";
import type { GoogleAccount } from "~/features/mailbox/server/service";
import { eq } from "drizzle-orm";
import { forgetAccessToken } from "~/features/google/server/gmail";
import { googleUrl } from "~/features/google/server/hosts";
import { publish } from "~/features/live/server/live-bus";
import { requestMailbox } from "~/features/mailbox/server/request-mailbox";
import { mailbox } from "~/features/mailbox/server/schema";
import {
  addressOf,
  googleOf,
  setGoogle,
} from "~/features/mailbox/server/service";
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

function back(headers: Headers, box: Mailbox, result: string) {
  headers.set("location", `/mail/${box.number}/settings?google=${result}`);
  headers.append("set-cookie", cookie("", 0));
  return new Response(null, { status: 302, headers });
}

/** GET /api/google/connect?box=<number>: sends the person to Google's consent page. */
export async function startGoogle(request: Request) {
  const { mailbox: box, headers } = await requestMailbox(request);
  if (!box || !googleReady())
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
    // Google opens with this account picked, not with the first one in the browser.
    login_hint: addressOf(box),
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  });
  headers.append(
    "set-cookie",
    cookie(`${state}.${verifier}.${box.number}`, 600),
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
  const query = new URL(request.url).searchParams;
  const saved = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(
    request.headers.get("cookie") ?? "",
  )?.[1];
  const [state = "", verifier = "", number = "1"] = saved?.split(".") ?? [];
  // Only a number of the signed-in person's own mailboxes finds one.
  const { mailbox: box, headers } = await requestMailbox(
    request,
    Number(number),
  );
  if (!box) return new Response("Not found", { status: 404, headers });
  if (!state || !same(state, query.get("state") ?? ""))
    return back(headers, box, "expired");
  const code = query.get("code");
  if (!code) return back(headers, box, "denied");
  try {
    const account = await exchange(code, verifier);
    if (!account) return back(headers, box, "missing");
    if (await hasOther(box, account.email)) return back(headers, box, "other");
    await setGoogle(db, box, account);
    forgetAccessToken(box);
    publish(box);
    return back(headers, box, "connected");
  } catch (error) {
    console.error("Connecting Google failed", error);
    return back(headers, box, "failed");
  }
}

/** Whether another mailbox of the person already has this address. */
async function hasOther(box: Mailbox, address: string) {
  const own = await db
    .select()
    .from(mailbox)
    .where(eq(mailbox.userId, box.userId));
  return own.some((item) => item.id !== box.id && addressOf(item) === address);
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
  publish(box);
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
