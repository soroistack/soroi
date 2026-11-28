const EVENT = "soroi:open-switcher";

/** Opens the ⌘K app switcher from a button or a menu item. */
export function openSuiteSwitcher() {
  window.dispatchEvent(new Event(EVENT));
}

export function onOpenSuiteSwitcher(listener: () => void) {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
