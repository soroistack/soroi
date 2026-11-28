import { useSyncExternalStore } from "react";

// One palette per page. A module-level store lets any button open it without a provider.
let open = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setCommandPaletteOpen(next: boolean) {
  if (open === next) return;
  open = next;
  for (const listener of listeners) listener();
}

export function toggleCommandPalette() {
  setCommandPaletteOpen(!open);
}

export function useCommandPaletteOpen() {
  return useSyncExternalStore(
    subscribe,
    () => open,
    () => false,
  );
}
