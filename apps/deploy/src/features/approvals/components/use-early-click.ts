import { useEffect, useRef } from "react";

// The server-rendered page shows its buttons before React runs. This script holds a click made on
// a marked button until then, and useEarlyClick makes it again.
export function earlyClickScript() {
  return {
    children: `addEventListener("click",function(e){var b=e.target.closest("[data-early-click]");if(b){e.stopImmediatePropagation();b.dataset.earlyClick="held"}},true)`,
  };
}

export function useEarlyClick() {
  const ref = useRef<HTMLButtonElement>(null);
  // effect: it runs once React handles this button's clicks.
  useEffect(() => {
    const button = ref.current;
    if (!button) return;
    const held = button.dataset.earlyClick === "held";
    delete button.dataset.earlyClick;
    if (held) button.click();
  }, []);
  return { ref, "data-early-click": "", suppressHydrationWarning: true };
}
