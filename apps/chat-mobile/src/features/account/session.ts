import type { Account } from "~/features/account/account";
import { useSyncExternalStore } from "react";
import {
  forgetAccount,
  loadAccount,
  saveAccount,
} from "~/features/account/account";
import { loadChat, wipeChat } from "~/features/chat/store";
import { wipeDrafts } from "~/features/composer/drafts";
import { wipeFiles } from "~/features/files/local-files";
import { stopPush } from "~/features/push/push";

// The signed-in account, shared by the screens and the sync. Signing out deletes the phone's copy.
// undefined while the account is read at start-up, null when signed out.

const STOP_PUSH_MS = 3000;
const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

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

/** The signed-in account, for screens that only a signed-in person sees. */
export function useAccount() {
  return useSession().account!;
}

export async function startSession() {
  const account = await loadAccount();
  if (account) loadChat();
  set({ account, expired: false });
}

export async function signIn(account: Account) {
  wipeChat();
  wipeFiles();
  wipeDrafts();
  await saveAccount(account);
  set({ account, expired: false });
}

/** `expired` is true when the server refused the token, so the welcome screen can say why. */
export async function signOut(expired = false) {
  // A dead connection must not hold the person back.
  await Promise.race([stopPush(), sleep(STOP_PUSH_MS)]);
  await forgetAccount();
  set({ account: null, expired });
  wipeChat();
  wipeFiles();
  wipeDrafts();
}
