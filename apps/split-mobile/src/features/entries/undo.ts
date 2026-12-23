import { useSyncExternalStore } from "react";

// The last deleted entry, so the group screen can offer Undo for a few seconds after a sheet closes.

export type Undo = { groupId: string; entryId: string; label: string };

const SHOW_MS = 6_000;
let current: Undo | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function set(next: Undo | null) {
  current = next;
  for (const listener of listeners) listener();
}

export function offerUndo(undo: Undo) {
  clearTimeout(timer);
  set(undo);
  timer = setTimeout(() => set(null), SHOW_MS);
}

export function clearUndo() {
  clearTimeout(timer);
  set(null);
}

export function useUndo() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => current,
  );
}
