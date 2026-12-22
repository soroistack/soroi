import type { Actor } from "~/features/media/server/service";
import {
  deleteCookie,
  getCookie,
  setCookie,
} from "@tanstack/react-start/server";
import {
  signUnlockToken,
  UNLOCK_COOKIE,
  UNLOCK_SECONDS,
  verifyUnlockToken,
} from "~/features/private/server/unlock-token";
import { env } from "~/platform/env";

export function isUnlocked(actor: Actor) {
  return verifyUnlockToken(env.AUTH_SECRET, getCookie(UNLOCK_COOKIE), actor);
}

export function markUnlocked(actor: Actor) {
  setCookie(UNLOCK_COOKIE, signUnlockToken(env.AUTH_SECRET, actor), {
    httpOnly: true,
    sameSite: "strict",
    secure: env.BASE_URL.startsWith("https://"),
    path: "/",
    maxAge: UNLOCK_SECONDS,
  });
}

export function markLocked() {
  deleteCookie(UNLOCK_COOKIE, { path: "/" });
}
