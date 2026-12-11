const MAC: Record<string, string> = { Mod: "⌘", Alt: "⌥", Shift: "⇧" };
const OTHER: Record<string, string> = {
  Mod: "Ctrl",
  Alt: "Alt",
  Shift: "Shift",
};

export function isMac() {
  return /Mac|iPhone|iPad/.test(navigator.platform);
}

/** A key list like ["Mod", "Alt", "1"] as "⌘⌥1" on a Mac and "Ctrl+Alt+1" elsewhere. */
export function shortcutLabel(keys: string[], mac: boolean) {
  return mac
    ? keys.map((key) => MAC[key] ?? key).join("")
    : keys.map((key) => OTHER[key] ?? key).join("+");
}
