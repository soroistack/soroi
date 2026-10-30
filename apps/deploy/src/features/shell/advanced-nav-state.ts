// The open state of the sidebar's "Advanced" group, per signed-in user.
// Storage can be missing or blocked (private mode, quota), so every access is guarded.

const KEY_PREFIX = "orbit:nav-advanced:";
const listeners = new Set<() => void>();

function keyOf(viewerId: string | null) {
  return `${KEY_PREFIX}${viewerId ?? "anon"}`;
}

export function readAdvancedOpen(viewerId: string | null) {
  try {
    return localStorage.getItem(keyOf(viewerId)) === "1";
  } catch {
    return false;
  }
}

export function writeAdvancedOpen(viewerId: string | null, open: boolean) {
  try {
    localStorage.setItem(keyOf(viewerId), open ? "1" : "0");
  } catch {
    // Not remembered. The group still opens and closes for this page view.
  }
  for (const listener of listeners) listener();
}

// For useSyncExternalStore. Other tabs report changes through the storage event.
export function subscribeAdvancedOpen(onChange: () => void) {
  listeners.add(onChange);
  try {
    window.addEventListener("storage", onChange);
  } catch {
    // No window outside the browser.
  }
  return () => {
    listeners.delete(onChange);
    try {
      window.removeEventListener("storage", onChange);
    } catch {
      // No window outside the browser.
    }
  };
}
