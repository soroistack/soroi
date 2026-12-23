import type { Space } from "~/features/personal/components/space-context";

const COOKIE = "soroi_chat_space";

/** Chat opens in the space the person used last. */
export function rememberSpace(space: Space) {
  document.cookie = `${COOKIE}=${space};path=/;max-age=31536000;samesite=lax`;
}

export function lastSpace(cookies: string | null): Space {
  return cookies?.split(/;\s*/).includes(`${COOKIE}=personal`)
    ? "personal"
    : "workspace";
}
