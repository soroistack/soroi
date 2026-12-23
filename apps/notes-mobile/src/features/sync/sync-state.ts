import type { Account } from "~/features/account/account";
import { useSyncExternalStore } from "react";
import { AppState } from "react-native";
import {
  forgetAccount,
  loadAccount,
  saveAccount,
} from "~/features/account/account";
import { endSignIn, resumeSignOuts } from "~/features/account/sign-outs";
import { docImages } from "~/features/doc/doc";
import {
  disconnectPages,
  onPagesChange,
  sqliteStore,
} from "~/features/store/db";
import { cacheImages } from "~/features/store/images";
import { createApi, isApiError } from "~/features/sync/api";
import { runSync } from "~/features/sync/sync";

export type SyncState = {
  account: Account | null;
  /** True until the account is read from the keychain. */
  loading: boolean;
  running: boolean;
  lastSync: Date | null;
  error: string | null;
  /** The account's token stopped working. The person signs in again. */
  signedOut: boolean;
  notes: string[];
};

let state: SyncState = {
  account: null,
  loading: true,
  running: false,
  lastSync: null,
  error: null,
  signedOut: false,
  notes: [],
};
const listeners = new Set<() => void>();

function set(next: Partial<SyncState>) {
  state = { ...state, ...next };
  for (const l of listeners) l();
}

export function useSyncState() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => state,
  );
}

export function currentAccount() {
  return state.account;
}

let again = false;

export async function syncNow() {
  const account = state.account;
  if (!account) return;
  if (state.running) {
    again = true;
    return;
  }
  set({ running: true });
  try {
    const out = await runSync(
      sqliteStore,
      createApi(account.base, account.token),
    );
    const srcs = (await sqliteStore.pages()).flatMap((p) => docImages(p.doc));
    await cacheImages(srcs, account.base, account.token);
    const notes = [
      ...(out.conflicts
        ? [
            `${out.conflicts} page(s) changed here and on the web. Your version is kept as a copy.`,
          ]
        : []),
      ...out.refused,
    ];
    set({ lastSync: new Date(), error: null, notes, signedOut: false });
  } catch (error) {
    if (isApiError(error, "unauthorized"))
      set({ signedOut: true, error: "Sign in to Soroi again." });
    else
      set({ error: error instanceof Error ? error.message : "Sync failed." });
  } finally {
    set({ running: false });
    if (again) {
      again = false;
      void syncNow();
    }
  }
}

let timer: ReturnType<typeof setTimeout> | null = null;

/** Syncs a few seconds after the last edit, so typing does not send a request per key. */
function syncSoon() {
  if (!state.account) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), 3000);
}

export async function startSync() {
  void resumeSignOuts();
  const account = await loadAccount();
  set({ account, loading: false });
  onPagesChange(() => {
    if (!state.running) syncSoon();
  });
  AppState.addEventListener("change", (s) => {
    if (s === "active") void syncNow();
  });
  void syncNow();
}

export async function signIn(account: Account) {
  await saveAccount(account);
  set({ account, signedOut: false, error: null });
  await syncNow();
}

export async function disconnect() {
  if (state.account) await endSignIn(state.account);
  await forgetAccount();
  disconnectPages();
  set({
    account: null,
    lastSync: null,
    error: null,
    notes: [],
    signedOut: false,
  });
}
