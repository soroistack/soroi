import { useEffect, useRef } from "react";
import { isFindShortcut } from "./find-shortcut";

/**
 * Runs `onFind` on Ctrl+F (⌘F) in place of the browser find bar, like Linear.
 * Return false from `onFind` to let the browser find bar open after all.
 * An open dialog keeps the browser find bar, so the page behind it does not take focus.
 */
export function useFindShortcut(onFind: () => boolean | void, enabled = true) {
  const latest = useRef(onFind);
  latest.current = onFind;

  // effect: the shortcut must work wherever focus is, so it listens on the window.
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !isFindShortcut(e)) return;
      if (document.querySelector("[role=dialog],dialog[open]")) return;
      if (latest.current() === false) return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled]);
}
