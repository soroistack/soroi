import type { FrameworkAdapter } from "@soroi/auth";
import {
  hostCookieName,
  isHttps,
  isLockProof,
  LOCK_COOKIE_SECONDS,
  lockProof,
  readCookie,
  sessionCookieName,
} from "@soroi/suite/browser-lock";
import { env } from "~/platform/env";

// Account trusts the shared session cookie only from the browser that signed in here.
// See @soroi/suite/browser-lock for why. Without DEPLOY_RELAY_SECRET the lock is off.

const secret = env.DEPLOY_RELAY_SECRET;
const SESSION_COOKIE = sessionCookieName(env.BASE_URL);
const BROWSER_COOKIE = hostCookieName(env.BASE_URL, "account_browser");

const browserCookie = (sessionToken: string) =>
  secret ? lockProof(secret, "account-browser", sessionToken) : null;

/** The request as auth may see it: without the session cookie when another browser signed in with it. */
export function lockedRequest(request: Request) {
  const cookies = request.headers.get("cookie");
  const token = readCookie(cookies, SESSION_COOKIE);
  if (
    !secret ||
    !token ||
    isLockProof(
      secret,
      "account-browser",
      token,
      readCookie(cookies, BROWSER_COOKIE),
    )
  ) {
    return request;
  }
  const headers = new Headers(request.headers);
  headers.set(
    "cookie",
    (cookies ?? "")
      .split(";")
      .filter((part) => part.split("=")[0]?.trim() !== SESSION_COOKIE)
      .join(";"),
  );
  // Without the body: auth never reads it, and a copy would take it from the server function.
  return new Request(request.url, { method: request.method, headers });
}

/** Sets Account's own cookie each time auth sets a session cookie, and hides sessions of other browsers. */
export function lockToBrowser(adapter: FrameworkAdapter): FrameworkAdapter {
  // Auth keeps its state per Request object, so one request must always give the same copy.
  const locked = new WeakMap<Request, Request>();
  return {
    ...adapter,
    async getRequest() {
      const request = await adapter.getRequest();
      const known = locked.get(request) ?? lockedRequest(request);
      locked.set(request, known);
      return known;
    },
    setCookie(name, value, options) {
      const proof = name === SESSION_COOKIE && value && browserCookie(value);
      if (proof) {
        const { domain: _shared, ...own } = options;
        void adapter.setCookie(BROWSER_COOKIE, proof, {
          ...own,
          maxAge: LOCK_COOKIE_SECONDS,
        });
      }
      return adapter.setCookie(name, value, options);
    },
  };
}

/** The same for auth's own routes (Google sign-in, e-mail links), which build their response themselves. */
export function lockedHandler(
  handler: (request: Request) => Promise<Response>,
) {
  return async ({ request }: { request: Request }) => {
    const response = await handler(lockedRequest(request));
    const token = response.headers
      .getSetCookie()
      .map((cookie) => readCookie(cookie, SESSION_COOKIE))
      .find(Boolean);
    const proof = token && browserCookie(token);
    if (proof) {
      response.headers.append(
        "set-cookie",
        `${BROWSER_COOKIE}=${proof}; Path=/; Max-Age=${LOCK_COOKIE_SECONDS}; HttpOnly; SameSite=Lax${isHttps(env.BASE_URL) ? "; Secure" : ""}`,
      );
    }
    return response;
  };
}

/** The session token of a request that passed the lock. */
export function sessionToken(request: Request) {
  return readCookie(
    lockedRequest(request).headers.get("cookie"),
    SESSION_COOKIE,
  );
}
