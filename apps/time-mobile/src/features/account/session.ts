import type { Account } from "~/features/account/account";
import { useSyncExternalStore } from "react";
import {
  forgetAccount,
  loadAccount,
  saveAccount,
} from "~/features/account/account";
import { endSignIn, resumeSignOuts } from "~/features/account/sign-outs";
import { wipe } from "~/features/store/db";
import { resetData } from "~/features/sync/data";

// The signed-in account, shared by the screens and the API client. Signing out deletes the phone's copy.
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
  void resumeSignOuts();
  set({ account: await loadAccount(), expired: false });
}

export async function signIn(account: Account) {
  wipe();
  await saveAccount(account);
  set({ account, expired: false });
}

/** `expired` is true when the server refused the token, so the welcome screen can say why. */
export async function signOut(expired = false) {
  if (session.account) await endSignIn(session.account);
  await forgetAccount();
  wipe();
  resetData();
  set({ account: null, expired });
}
