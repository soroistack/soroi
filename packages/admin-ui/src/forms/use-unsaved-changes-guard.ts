import { useEffect } from "react";

// Asks before the tab closes or reloads while the form has unsaved changes.
// In-app navigation needs the router's own blocker, e.g. TanStack Router's useBlocker.
export function useUnsavedChangesGuard(dirty: boolean) {
  // effect: beforeunload is a window event with no React equivalent.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);
}
