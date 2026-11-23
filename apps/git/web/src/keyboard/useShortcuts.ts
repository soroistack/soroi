import { useEffect } from "react";
import { openPalette } from "../palette/store";

// useShortcuts binds ⌘K and Ctrl+K to the command palette. It listens on window, so it needs an effect.
export function useShortcuts() {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openPalette("commands");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
