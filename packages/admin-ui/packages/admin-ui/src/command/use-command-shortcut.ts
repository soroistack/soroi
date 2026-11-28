import { useEffect } from "react";

// Calls onOpen on ⌘K (macOS) or Ctrl+K.
export function useCommandShortcut(onOpen: () => void) {
  // effect: a global keyboard shortcut needs a window listener.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        onOpen();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onOpen]);
}
