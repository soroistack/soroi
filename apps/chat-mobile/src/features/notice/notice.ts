import { useSyncExternalStore } from "react";

// One short line about something that did not work. It goes away by itself.

const SHOW_MS = 4000;

let notice: string | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function set(next: string | null) {
  notice = next;
  for (const listener of listeners) listener();
}

export function showNotice(text: string) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => set(null), SHOW_MS);
  set(text);
}

export function showError(error: unknown) {
  showNotice(error instanceof Error ? error.message : "Something went wrong.");
}

export function useNotice() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => notice,
  );
}
