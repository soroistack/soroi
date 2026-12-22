import type { Account } from "~/features/account/account";
import { useSyncExternalStore } from "react";
import {
  forgetAccount,
  loadAccount,
  saveAccount,
} from "~/features/account/account";

// The signed-in account, shared by the screens and the backup. undefined while the account is read
// at start-up, null when signed out. Signing in or out runs the `onChange` hooks, so the backup can
// forget what it sent for the person before.

type Session = { account: Account | null | undefined; expired: boolean };

let session: Session = { account: undefined, expired: false };
const listeners = new Set<() => void>();
const changeHooks = new Set<() => Promise<void> | void>();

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

/** Runs when a person signs in or out, before the screens change. */
export function onAccountChange(hook: () => Promise<void> | void) {
  changeHooks.add(hook);
}

async function runHooks() {
  for (const hook of changeHooks) await hook();
}

export async function startSession() {
  set({ account: await loadAccount(), expired: false });
}

/** The account as stored, for the background task, which runs without the screens. */
export async function readAccount() {
  if (session.account === undefined) await startSession();
  return currentAccount();
}

export async function signIn(account: Account) {
  const before = currentAccount();
  await saveAccount(account);
  if (before?.email !== account.email) await runHooks();
  set({ account, expired: false });
}

/** `expired` is true when the server refused the token, so the welcome screen can say why. */
export async function signOut(expired = false) {
  await forgetAccount();
  await runHooks();
  set({ account: null, expired });
}
