import type { Account } from "~/features/account/account";
import { useSyncExternalStore } from "react";
import {
  forgetAccount,
  loadAccount,
  saveAccount,
} from "~/features/account/account";

// The signed-in account, shared by the screens and the API client.
// undefined while SecureStore is read at start-up, null when signed out.

type Session = { account: Account | null | undefined; expired: boolean };

let session: Session = { account: undefined, expired: false };
const listeners = new Set<() => void>();

function set(next: Session) {
  session = next;
  for (const listener of listeners) listener();
}

export function currentAccount() {
  return session.account ?? null;
}

export function useSession() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => session,
  );
}

export async function startSession() {
  set({ account: await loadAccount(), expired: false });
}

export async function signIn(account: Account) {
  await saveAccount(account);
  set({ account, expired: false });
}

let beforeSignOut: (() => Promise<void>) | null = null;

/** The vault registers its wipe here, so every sign-out also removes the keys and the local copy. */
export function onSignOut(hook: () => Promise<void>) {
  beforeSignOut = hook;
}

/** `expired` is true when the server refused the token, so the welcome screen can say why. */
export async function signOut(expired = false) {
  await beforeSignOut?.().catch(() => undefined);
  await forgetAccount();
  set({ account: null, expired });
}
