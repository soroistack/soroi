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

export function setDiffMode(m: DiffMode) {
  mode = m;
  try {
    localStorage.setItem("diff-mode", m);
  } catch {}
  listeners.forEach((l) => l());
}

export function useDiffMode(): DiffMode {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => mode,
  );
}
