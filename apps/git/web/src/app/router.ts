import { useSyncExternalStore } from "react";
import type { Page } from "./types";

type State = { page: Page; url: string; pending: boolean };

function readInitialPage(): Page {
  const el = document.getElementById("page-data");
  return JSON.parse(el?.textContent ?? "null") as Page;
}

let state: State = { page: readInitialPage(), url: location.pathname + location.search, pending: false };
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useRouter() {
  return useSyncExternalStore(subscribe, () => state);
}

// Page data fetched on hover is reused for a few seconds, so the click feels instant.
const prefetchTTL = 8000;
const cache = new Map<string, { at: number; page: Promise<Page> }>();

function fetchPage(url: string): Promise<Page> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < prefetchTTL) return hit.page;
  const page = fetch("/api/page?path=" + encodeURIComponent(url), { headers: { Accept: "application/json" } }).then((r) => {
    if (!r.ok) throw new Error("page " + r.status);
    return r.json() as Promise<Page>;
  });
  cache.set(url, { at: Date.now(), page });
  page.catch(() => cache.delete(url));
  return page;
}

export function prefetch(url: string) {
  if (isLocal(url)) fetchPage(url);
}

export function isLocal(url: string) {
  return url.startsWith("/") && !url.startsWith("//") && !/\/raw\//.test(url);
}

function setTitle(page: Page) {
  document.title = page.title ? `${page.title} · ${page.instance.name}` : page.instance.name;
}

let navSeq = 0;

export async function navigate(url: string, opts: { replace?: boolean; fromPop?: boolean } = {}) {
  const seq = ++navSeq;
  set({ pending: true });
  let page: Page;
  try {
    page = await fetchPage(url);
  } catch {
    location.href = url;
    return;
  }
  if (seq !== navSeq) return;
  if (page.redirect) {
    cache.delete(url);
    if (!isLocal(page.redirect)) {
      location.href = page.redirect;
      return;
    }
    return navigate(page.redirect, { replace: true });
  }
  const hash = url.split("#")[1];
  if (!opts.fromPop) {
    if (opts.replace) history.replaceState(null, "", url);
    else history.pushState(null, "", url);
  }
  set({ page, url, pending: false });
  setTitle(page);
  if (!opts.fromPop) {
    if (hash) {
      // pushState does not update :target, which highlights the line. A fragment change after render does.
      setTimeout(() => {
        location.replace("#" + hash);
        document.getElementById(hash)?.scrollIntoView({ block: "center" });
      });
    } else window.scrollTo(0, 0);
  }
}

// refresh reloads the current page after a change, such as a new SSH key.
export function refresh() {
  cache.clear();
  return navigate(state.url, { replace: true });
}

window.addEventListener("popstate", () => {
  const next = location.pathname + location.search;
  // A line-number anchor changes only the hash. The page data is the same.
  if (next === state.url.split("#")[0]) return;
  navigate(next + location.hash, { fromPop: true });
});

export function currentPage() {
  return state.page;
}
