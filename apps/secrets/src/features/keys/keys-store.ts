import type { AccountKeys } from "@soroi/secrets-crypto";
import { useSyncExternalStore } from "react";

export interface Unlocked {
  accountId: string;
  keys: AccountKeys;
}

// Unlocked keys live only in this tab's memory. A reload or "Lock" forgets them.
let unlocked: Unlocked | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function setUnlocked(next: Unlocked) {
  unlocked = next;
  emit();
}

export function lock() {
  unlocked = null;
  emit();
}

export function currentKeys() {
  return unlocked;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useUnlocked() {
  return useSyncExternalStore(
    subscribe,
    () => unlocked,
    () => null,
  );
}
