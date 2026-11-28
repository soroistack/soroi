import { useSyncExternalStore } from "react";

export type DiffMode = "inline" | "split";

// The chosen diff layout is a per-browser preference, so it lives in localStorage.
function read(): DiffMode {
  try {
    return localStorage.getItem("diff-mode") === "split" ? "split" : "inline";
  } catch {
    return "inline";
  }
}

let mode: DiffMode = read();
const listeners = new Set<() => void>();

export function setDiffMode(next: DiffMode) {
  mode = next;
  try {
    localStorage.setItem("diff-mode", next);
  } catch {
    // Private mode or storage turned off: the choice lasts until the page reloads.
  }
  for (const listener of listeners) listener();
}

// The server renders the inline view. The browser switches after hydration when the visitor chose split.
export function useDiffMode(): DiffMode {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => mode,
    () => "inline",
  );
}
