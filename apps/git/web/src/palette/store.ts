import { useSyncExternalStore } from "react";
import { currentPage } from "../app/router";

export type PaletteMode = "commands" | "files" | "refs" | "code";
export type CodeMatch = { path: string; line: number; text: string };
type State = {
  open: boolean;
  mode: PaletteMode;
  query: string;
  repos: string[] | null;
  files: string[] | null;
  filesKey: string;
  matches: CodeMatch[] | null;
  matchesQuery: string;
  searching: boolean;
};

let state: State = { open: false, mode: "commands", query: "", repos: null, files: null, filesKey: "", matches: null, matchesQuery: "", searching: false };
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

// openPalette shows the palette and starts loading the data the mode needs. The data stays cached for later opens.
export function openPalette(mode: PaletteMode = "commands", query = "") {
  set({ open: true, mode, query });
  if (mode === "commands" && state.repos === null) {
    fetch("/api/palette")
      .then((r) => r.json())
      .then((d) => set({ repos: d.repos ?? [] }))
      .catch(() => set({ repos: [] }));
  }
  if (mode === "commands" || mode === "files") loadFiles();
  if (mode === "code") searchCode(query, 0);
}

function loadFiles() {
  const page = currentPage();
  if (!("repo" in page) || page.repo.empty) return;
  const { namespace, name, ref } = page.repo;
  const key = `${namespace}/${name}@${ref}`;
  if (state.filesKey === key) return;
  set({ files: null, filesKey: key });
  fetch(`/api/repos/${namespace}/${name}/files?ref=${encodeURIComponent(ref)}`)
    .then((r) => r.json())
    .then((d) => state.filesKey === key && set({ files: d.files ?? [] }))
    .catch(() => state.filesKey === key && set({ files: [] }));
}

let searchTimer = 0;
let searchAbort: AbortController | null = null;

function stopSearch() {
  clearTimeout(searchTimer);
  searchAbort?.abort();
  searchAbort = null;
}

// searchCode runs a code search after the user stops typing. A newer query cancels the older request.
export function searchCode(query: string, delay = 200) {
  stopSearch();
  const page = currentPage();
  const q = query.trim();
  if (!("repo" in page) || q.length < 2) {
    set({ matches: null, matchesQuery: "", searching: false });
    return;
  }
  const { namespace, name, ref } = page.repo;
  set({ searching: true });
  searchTimer = window.setTimeout(() => {
    const ctrl = new AbortController();
    searchAbort = ctrl;
    fetch(`/api/repos/${namespace}/${name}/search?q=${encodeURIComponent(q)}&ref=${encodeURIComponent(ref)}`, { signal: ctrl.signal })
      .then((r) => r.json())
      .then((d) => ctrl.signal.aborted || set({ matches: d.matches ?? [], matchesQuery: q, searching: false }))
      .catch(() => ctrl.signal.aborted || set({ matches: [], matchesQuery: q, searching: false }));
  }, delay);
}

export function closePalette() {
  stopSearch();
  set({ open: false, matches: null, matchesQuery: "", searching: false });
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
