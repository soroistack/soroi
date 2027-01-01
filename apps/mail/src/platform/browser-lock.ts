import type { FrameworkAdapter } from "@soroi/auth";
import {
  hostCookieName,
  isHttps,
  isLockProof,
  isUnlockTicket,
  LOCK_COOKIE_SECONDS,
  lockProof,
  readCookie,
  sessionCookieName,
  withoutCookie,
} from "@soroi/suite/browser-lock";
import { env } from "~/platform/env";

const secret = env.MAIL_RELAY_SECRET;
const SESSION_COOKIE = sessionCookieName(env.BASE_URL);
const BROWSER_COOKIE = hostCookieName(env.BASE_URL, "mail_browser");
const STATE_COOKIE = hostCookieName(env.BASE_URL, "mail_unlock");
const STATE_SECONDS = 3600;

export function lockedRequest(request: Request) {
  const cookies = request.headers.get("cookie");
  const token = readCookie(cookies, SESSION_COOKIE);
  const unlocked =
    !secret ||
    !token ||
    isLockProof(
      secret,
      "mail-browser",
      token,
      readCookie(cookies, BROWSER_COOKIE),
    );
  return unlocked ? request : withoutCookie(request, SESSION_COOKIE);
}

export function lockToBrowser(adapter: FrameworkAdapter): FrameworkAdapter {
  const locked = new WeakMap<Request, Request>();
  return {
    ...adapter,
    async getRequest() {
      const request = await adapter.getRequest();
      const known = locked.get(request) ?? lockedRequest(request);
      locked.set(request, known);
      return known;
    },
  };
}

function cookie(name: string, value: string, maxAge: number) {
  return `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${isHttps(env.BASE_URL) ? "; Secure" : ""}`;
}

export function unlockStateCookie(state: string, path: string) {
  const back = encodeURIComponent(path);
  return cookie(
    STATE_COOKIE,
    `${state}.${back.length > 3000 ? "%2F" : back}`,
    STATE_SECONDS,
  );
}

export function unlockWithTicket(headers: Headers, ticket: string) {
  const cookies = headers.get("cookie");
  const token = readCookie(cookies, SESSION_COOKIE);
  const started = readCookie(cookies, STATE_COOKIE) ?? "";
  const dot = started.indexOf(".");
  if (!secret || !token || dot < 1) return null;
  const state = started.slice(0, dot);
  if (
    !isUnlockTicket(secret, ticket, { app: "mail", state, sessionToken: token })
  )
    return null;
  return {
    path: decodeURIComponent(started.slice(dot + 1)),
    cookies: [
      cookie(
        BROWSER_COOKIE,
        lockProof(secret, "mail-browser", token),
        LOCK_COOKIE_SECONDS,
      ),
      cookie(STATE_COOKIE, "", 0),
    ],
  };
}
