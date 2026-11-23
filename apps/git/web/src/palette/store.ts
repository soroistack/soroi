import { useSyncExternalStore } from "react";
import { currentPage } from "../app/router";

export type PaletteMode = "commands" | "files" | "refs";
type State = { open: boolean; mode: PaletteMode; repos: string[] | null; files: string[] | null; filesKey: string };

let state: State = { open: false, mode: "commands", repos: null, files: null, filesKey: "" };
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

// openPalette shows the palette and starts loading the data the mode needs. The data stays cached for later opens.
export function openPalette(mode: PaletteMode = "commands") {
  set({ open: true, mode });
  const page = currentPage();
  if (mode === "commands" && state.repos === null) {
    fetch("/api/palette")
      .then((r) => r.json())
      .then((d) => set({ repos: d.repos ?? [] }))
      .catch(() => set({ repos: [] }));
  }
  if (mode === "files" && "repo" in page) {
    const { namespace, name, ref } = page.repo;
    const key = `${namespace}/${name}@${ref}`;
    if (state.filesKey === key) return;
    set({ files: null, filesKey: key });
    fetch(`/api/repos/${namespace}/${name}/files?ref=${encodeURIComponent(ref)}`)
      .then((r) => r.json())
      .then((d) => state.filesKey === key && set({ files: d.files ?? [] }))
      .catch(() => set({ files: [] }));
  }
}

export function closePalette() {
  set({ open: false });
}

// forgetRepos drops the cached repo list, for example after a new repo is created.
export function forgetRepos() {
  set({ repos: null });
}

export function usePalette() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}
