import type { SignOut } from "~/features/account/account";
import { useSyncExternalStore } from "react";
import { loadSignOuts, saveSignOuts } from "~/features/account/account";

// Signing out works without a connection. The token waits here, also while the app is closed,
// until the server confirms that it ended it. Every Soroi phone app has the same file.

const TIMEOUT_MS = 10_000;
const RETRY_MS = 30_000;

let waiting: SignOut[] = [];
let failed = false;
let sending = false;
let retry: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

/** True while the server has not ended a sign-in that this phone signed out of. */
export function useSignOutWaits() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => failed,
  );
}

async function endOnServer({ base, token }: SignOut) {
  // Android waits forever on a dead connection.
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${base}/auth/revoke`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      signal: abort.signal,
    });
    return res.status === 204;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

async function save(next: SignOut[]) {
  waiting = next;
  // Signing out goes on when the phone cannot store the token. The app still sends it while it is open.
  await saveSignOuts(next).catch((error: unknown) =>
    console.warn("Sign-out not stored", error),
  );
}

async function send() {
  if (sending) return;
  sending = true;
  clearTimeout(retry);
  for (const signOut of waiting) {
    if (await endOnServer(signOut)) {
      await save(waiting.filter((other) => other.token !== signOut.token));
    }
  }
  sending = false;
  failed = waiting.length > 0;
  notify();
  if (failed) retry = setTimeout(() => void send(), RETRY_MS);
}

/** Call once when the app starts: sends what an earlier run could not. */
export async function resumeSignOuts() {
  waiting = [...(await loadSignOuts()), ...waiting];
  void send();
}

/** Ends this token on the server, now or at the next connection. */
export async function endSignIn({ base, token }: SignOut) {
  await save([
    ...waiting.filter((other) => other.token !== token),
    { base, token },
  ]);
  void send();
}
