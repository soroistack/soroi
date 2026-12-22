import type {
  CodeMatch,
  PaletteContext,
  PaletteMode,
} from "~/features/palette/palette";
import { useSyncExternalStore } from "react";
import { trpcClient } from "~/platform/trpc-client";

interface State {
  open: boolean;
  mode: PaletteMode;
  query: string;
  repos: string[] | null;
  files: string[] | null;
  filesKey: string;
  matches: CodeMatch[] | null;
  searching: boolean;
  allApps: boolean;
}

let state: State = {
  open: false,
  mode: "commands",
  query: "",
  repos: null,
  files: null,
  filesKey: "",
  matches: null,
  searching: false,
  allApps: false,
};
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  for (const l of listeners) l();
}

function loadRepos() {
  if (state.repos !== null) return;
  trpcClient.repos.paletteNames
    .query()
    .then((repos) => set({ repos }))
    .catch(() => set({ repos: [] }));
}

function loadFiles(ctx: PaletteContext) {
  const repo = ctx.repo;
  if (!repo || repo.empty) return;
  const key = `${repo.fullName}@${repo.ref}`;
  if (state.filesKey === key) return;
  set({ files: null, filesKey: key });
  trpcClient.browse.files
    .query({ ns: repo.namespace, name: repo.name, ref: repo.ref })
    .then((files) => {
      if (state.filesKey === key) set({ files });
    })
    .catch(() => {
      if (state.filesKey === key) set({ files: [] });
    });
}

let searchTimer: ReturnType<typeof setTimeout> | undefined;
let searchAbort: AbortController | null = null;

function stopSearch() {
  clearTimeout(searchTimer);
  searchAbort?.abort();
  searchAbort = null;
}

// Runs a code search after the user stops typing. A newer query cancels the older request.
export function searchCode(ctx: PaletteContext, query: string, delay = 200) {
  stopSearch();
  const repo = ctx.repo;
  const q = query.trim();
  if (!repo || q.length < 2) {
    set({ matches: null, searching: false });
    return;
  }
  set({ searching: true });
  searchTimer = setTimeout(() => {
    const ctrl = new AbortController();
    searchAbort = ctrl;
    trpcClient.browse.search
      .query(
        { ns: repo.namespace, name: repo.name, ref: repo.ref, q },
        { signal: ctrl.signal },
      )
      .then((matches) => {
        if (!ctrl.signal.aborted) set({ matches, searching: false });
      })
      .catch(() => {
        if (!ctrl.signal.aborted) set({ matches: [], searching: false });
      });
  }, delay);
}

// Shows the palette and starts loading what the mode needs. The data stays cached for later opens.
export function openPalette(
  ctx: PaletteContext,
  mode: PaletteMode = "commands",
  query = "",
) {
  set({ open: true, mode, query, allApps: false });
  if (mode === "commands") loadRepos();
  if (mode === "commands" || mode === "files") loadFiles(ctx);
  if (mode === "code") searchCode(ctx, query, 0);
}

// Lists every Soroi app instead of only the pinned ones, until the palette opens again.
export function showAllApps() {
  set({ allApps: true });
}

export function closePalette() {
  stopSearch();
  set({ open: false, matches: null, searching: false });
}

// Drops the cached repo list, for example after a new repo is created.
export function forgetRepos() {
  set({ repos: null });
}

const serverState = state;

export function usePalette() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => serverState,
  );
}
