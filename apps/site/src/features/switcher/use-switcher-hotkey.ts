import type { RefObject } from "react";
import { useEffect } from "react";

// ⌘K or Ctrl+K anywhere on the page focuses the switcher, like in every app of the suite.
export function useSwitcherHotkey(input: RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== "k") return;
      if (!event.metaKey && !event.ctrlKey) return;
      event.preventDefault();
      input.current?.scrollIntoView({ block: "center" });
      input.current?.focus({ preventScroll: true });
      input.current?.select();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [input]);
}
