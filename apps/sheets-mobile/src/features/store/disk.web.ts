// Expo web is for testing only. It keeps the sheets in localStorage under one prefix.
const PREFIX = "soroi-sheets:";

export function readJson<T>(name: string): T | null {
  const raw = localStorage.getItem(PREFIX + name);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function writeJson(name: string, value: unknown) {
  localStorage.setItem(PREFIX + name, JSON.stringify(value));
}

export function removeJson(name: string) {
  localStorage.removeItem(PREFIX + name);
}

export function wipeAll() {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(PREFIX)) localStorage.removeItem(key);
  }
}
