import { useSyncExternalStore } from "react";

// The Private collection's unlock token. It lives in memory only and dies after 10 minutes, as the
// server's does, or when the person leaves the Private screen. The app sends it in a header.

const HEADER = "x-photos-private";
const LIFETIME_MS = 10 * 60 * 1000;

let unlock: { token: string; until: number } | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function setUnlockToken(token: string, now = Date.now()) {
  unlock = { token, until: now + LIFETIME_MS };
  emit();
}

export function lockPrivate() {
  if (!unlock) return;
  unlock = null;
  emit();
}

export function isUnlocked(now = Date.now()) {
  return unlock !== null && unlock.until > now;
}

export function privateHeaders(now = Date.now()): Record<string, string> {
  return unlock && unlock.until > now ? { [HEADER]: unlock.token } : {};
}

export function useUnlocked() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => isUnlocked(),
  );
}
