import {
  hostCookieName,
  isHttps,
  isLockProof,
  isUnlockTicket,
  LOCK_COOKIE_SECONDS,
  lockProof,
  readCookie,
  sessionCookieName,
} from "@soroi/suite/browser-lock";
import { env } from "~/platform/env";

// Deploy lets a login in only in a browser that Soroi Account confirmed (/unlock). See
// @soroi/suite/browser-lock for why. Without DEPLOY_RELAY_SECRET, which production requires, the lock is off.

const SESSION_COOKIE = sessionCookieName(env.BASE_URL);
const BROWSER_COOKIE = hostCookieName(env.BASE_URL, "deploy_browser");
const KNOWN_COOKIE = hostCookieName(env.BASE_URL, "deploy_known");
const STATE_COOKIE = hostCookieName(env.BASE_URL, "deploy_unlock");
// Long enough to sign in at Soroi Account on the way.
const STATE_SECONDS = 3600;

export function isUnlockedBrowser(headers: Headers) {
  const secret = env.DEPLOY_RELAY_SECRET;
  if (!secret) return true;
  const cookies = headers.get("cookie");
  const token = readCookie(cookies, SESSION_COOKIE);
  return (
    token !== null &&
    isLockProof(
      secret,
      "deploy-browser",
      token,
      readCookie(cookies, BROWSER_COOKIE),
    )
  );
}

function cookie(name: string, value: string, maxAge: number) {
  return `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${isHttps(env.BASE_URL) ? "; Secure" : ""}`;
}

// Only the browser that started at /unlock can finish there, and it returns to the page it wanted.
export function unlockStateCookie(state: string, path: string) {
  const back = encodeURIComponent(path);
  // Browsers drop a cookie over 4 KB, e.g. with a long landing prompt in the path.
  return cookie(
    STATE_COOKIE,
    `${state}.${back.length > 3000 ? "%2F" : back}`,
    STATE_SECONDS,
  );
}

/** The page to open when the ticket is Account's word for this browser and this session, else null. */
export function pathOfTicket(headers: Headers, ticket: string) {
  const cookies = headers.get("cookie");
  const token = readCookie(cookies, SESSION_COOKIE);
  const started = readCookie(cookies, STATE_COOKIE) ?? "";
  const dot = started.indexOf(".");
  const state = started.slice(0, dot);
  return token &&
    dot > 0 &&
    isUnlockTicket(env.DEPLOY_RELAY_SECRET, ticket, {
      app: "deploy",
      state,
      sessionToken: token,
    })
    ? decodeURIComponent(started.slice(dot + 1))
    : null;
}

export function isKnownBrowser(headers: Headers, userId: string) {
  return isLockProof(
    env.DEPLOY_RELAY_SECRET,
    "deploy-known-browser",
    userId,
    readCookie(headers.get("cookie"), KNOWN_COOKIE),
  );
}

export function unlockedCookies(headers: Headers, userId: string) {
  const token = readCookie(headers.get("cookie"), SESSION_COOKIE) ?? "";
  const secret = env.DEPLOY_RELAY_SECRET;
  return [
    cookie(
      BROWSER_COOKIE,
      lockProof(secret, "deploy-browser", token),
      LOCK_COOKIE_SECONDS,
    ),
    cookie(
      KNOWN_COOKIE,
      lockProof(secret, "deploy-known-browser", userId),
      LOCK_COOKIE_SECONDS,
    ),
    cookie(STATE_COOKIE, "", 0),
  ];
}
