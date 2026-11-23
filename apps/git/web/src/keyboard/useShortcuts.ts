import { useEffect } from "react";
import type { Page } from "../app/types";
import { navigate } from "../app/router";
import { openPalette } from "../palette/store";

function isTyping(e: KeyboardEvent) {
  const el = e.target as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
}

// moveRow focuses the next or previous element marked data-nav-row, so j and k walk any list.
function moveRow(delta: number) {
  const rows = Array.from(document.querySelectorAll<HTMLElement>("[data-nav-row]"));
  if (rows.length === 0) return;
  const i = rows.indexOf(document.activeElement as HTMLElement);
  const next = rows[Math.min(rows.length - 1, Math.max(0, i === -1 ? 0 : i + delta))];
  next.focus();
  next.scrollIntoView({ block: "nearest" });
}

export const shortcutHelp: [string, string][] = [
  ["⌘K", "Command palette"],
  ["t", "Find a file"],
  ["w", "Switch branch or tag"],
  ["j / k", "Next or previous row"],
  ["g h", "Go home"],
  ["g c", "Go to commits"],
  ["g b", "Go to branches"],
  ["g m", "Go to merge requests"],
  ["g s", "Go to settings"],
  ["n", "New repository"],
];

// useShortcuts binds the global keys. It listens on window, so it needs an effect.
export function useShortcuts(page: Page) {
  useEffect(() => {
    let pendingG = 0;
    const repo = "repo" in page ? page.repo : undefined;
    const base = repo ? `/${repo.namespace}/${repo.name}` : "";
    const ref = repo ? encodeURI(repo.ref) : "";

    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openPalette("commands");
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e)) return;

      if (Date.now() - pendingG < 1000) {
        pendingG = 0;
        const targets: Record<string, string | undefined> = {
          h: "/",
          s: repo && repo.role === "admin" ? `${base}/settings` : "/settings",
          c: repo && !repo.empty ? `${base}/commits/${ref}` : undefined,
          b: repo && !repo.empty ? `${base}/branches` : undefined,
          m: repo && !repo.empty ? `${base}/merge_requests` : undefined,
          f: repo ? base : undefined,
        };
        const to = targets[e.key];
        if (to) {
          e.preventDefault();
          navigate(to);
        }
        return;
      }
      switch (e.key) {
        case "g":
          pendingG = Date.now();
          break;
        case "j":
          e.preventDefault();
          moveRow(1);
          break;
        case "k":
          e.preventDefault();
          moveRow(-1);
          break;
        case "t":
          if (repo && !repo.empty) {
            e.preventDefault();
            openPalette("files");
          }
          break;
        case "w":
          if (repo && !repo.empty) {
            e.preventDefault();
            openPalette("refs");
          }
          break;
        case "n":
          if (page.viewer) {
            e.preventDefault();
            navigate("/new");
          }
          break;
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [page]);
}
