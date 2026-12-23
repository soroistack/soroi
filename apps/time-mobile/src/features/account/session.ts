import type { Account } from "~/features/account/account";
import { useSyncExternalStore } from "react";
import {
  forgetAccount,
  loadAccount,
  saveAccount,
} from "~/features/account/account";
import { getValue, setValue, wipe, wipeCopy } from "~/features/store/db";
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
  set({ account: await loadAccount(), expired: false });
}

/** Changes that waited when the access ended stay when the same person signs in to the same workspace. */
export async function signIn(account: Account) {
  const owner = `${account.email} ${account.workspaceId}`;
  if (getValue<string>("owner") !== owner) wipe();
  setValue("owner", owner);
  await saveAccount(account);
  set({ account, expired: false });
}

/** `expired` is true when the server refused the token, so the welcome screen can say why. */
export async function signOut(expired = false) {
  await forgetAccount();
  if (expired) wipeCopy();
  else wipe();
  resetData();
  set({ account: null, expired });
}
