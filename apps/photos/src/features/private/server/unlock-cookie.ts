import type { Actor } from "~/features/media/server/service";
import {
  deleteCookie,
  getCookie,
  getRequestHeader,
  setCookie,
} from "@tanstack/react-start/server";
import {
  signUnlockToken,
  UNLOCK_COOKIE,
  UNLOCK_HEADER,
  UNLOCK_SECONDS,
  verifyUnlockToken,
} from "~/features/private/server/unlock-token";
import { env } from "~/platform/env";

export function isUnlocked(actor: Actor) {
  const token = getRequestHeader(UNLOCK_HEADER) ?? getCookie(UNLOCK_COOKIE);
  return verifyUnlockToken(env.AUTH_SECRET, token, actor);
}

/**
 * Opens the collection for 10 minutes. A browser gets an HttpOnly cookie. An app that signs in
 * with an API token gets the token back, and sends it in the x-photos-private header.
 */
export function markUnlocked(actor: Actor) {
  const token = signUnlockToken(env.AUTH_SECRET, actor);
  if (getRequestHeader("authorization")?.startsWith("Bearer "))
    return { token };
  setCookie(UNLOCK_COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: env.BASE_URL.startsWith("https://"),
    path: "/",
    maxAge: UNLOCK_SECONDS,
  });
  return { token: null };
}

export function markLocked() {
  deleteCookie(UNLOCK_COOKIE, { path: "/" });
}
