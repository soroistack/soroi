import { useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { currentAccount, signOut } from "~/features/account/session";
import {
  currentBooks,
  flush,
  onLocalChange,
  replaceBooks,
} from "~/features/store/books";
import { isSignedOut, remoteFor } from "~/features/sync/api";
import { apply, plan } from "~/features/sync/plan";

// Runs the sync at start, every 30 seconds while the app is open, when it comes back to the front,
// and 2 seconds after an edit. One sync runs at a time; a request during a sync runs once more after it.

export type SyncStatus = {
  syncing: boolean;
  lastSync: number | null;
  // The last sync failed, most likely for lack of a connection.
  error: string | null;
  // Sheets kept twice in the last sync, so the list can say so once.
  conflicts: number;
};

let status: SyncStatus = {
  syncing: false,
  lastSync: null,
  error: null,
  conflicts: 0,
};
const listeners = new Set<() => void>();
let running = false;
let again = false;

function setStatus(next: Partial<SyncStatus>) {
  status = { ...status, ...next };
  for (const listener of listeners) listener();
}

export function useSyncStatus() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => status,
  );
}

export function clearConflicts() {
  setStatus({ conflicts: 0 });
}

export async function syncNow() {
  const account = currentAccount();
  if (!account) return;
  if (running) {
    again = true;
    return;
  }
  running = true;
  setStatus({ syncing: true });
  try {
    const snapshot = currentBooks();
    const { updates, error } = await plan(
      snapshot.books,
      snapshot.deleted,
      remoteFor(account),
    );
    // The account may have changed while the requests ran.
    if (currentAccount() !== account) return;
    const now = currentBooks();
    const done = apply(now.books, now.deleted, updates);
    if (updates.length) replaceBooks(done.books, done.deleted, done.touched);
    if (isSignedOut(error)) {
      await signOut(true);
      return;
    }
    setStatus({
      error: error
        ? error instanceof Error
          ? error.message
          : "Sync failed."
        : null,
      lastSync: error ? status.lastSync : Date.now(),
      conflicts: status.conflicts + done.conflicts,
    });
  } finally {
    running = false;
    setStatus({ syncing: false });
    if (again) {
      again = false;
      void syncNow();
    }
  }
}

export function startSyncLoop() {
  void syncNow();
  const every = setInterval(() => void syncNow(), 30_000);
  let soon: ReturnType<typeof setTimeout> | null = null;
  const stopChanges = onLocalChange(() => {
    if (soon) clearTimeout(soon);
    soon = setTimeout(() => void syncNow(), 2_000);
  });
  const appState = AppState.addEventListener("change", (next) => {
    if (next === "active") void syncNow();
    else flush();
  });
  return () => {
    clearInterval(every);
    if (soon) clearTimeout(soon);
    stopChanges();
    appState.remove();
  };
}

export function resetSyncStatus() {
  setStatus({ syncing: false, lastSync: null, error: null, conflicts: 0 });
}
