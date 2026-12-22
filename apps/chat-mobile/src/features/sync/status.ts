import { useSyncExternalStore } from "react";

export type SyncStatus = {
  // False after a request got no answer, null before the first one.
  online: boolean | null;
  lastSync: number | null;
};

let status: SyncStatus = { online: null, lastSync: null };
const listeners = new Set<() => void>();

export function syncStatus() {
  return status;
}

export function setSyncStatus(next: Partial<SyncStatus>) {
  status = { ...status, ...next };
  for (const listener of listeners) listener();
}

export function useSyncStatus() {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, syncStatus);
}
