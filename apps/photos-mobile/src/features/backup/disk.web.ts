// Expo web has no file system. The browser build is for testing only, so the files sit in localStorage.

export function readJson<T>(name: string, fallback: T): T {
  const raw = localStorage.getItem(name);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJson(name: string, value: unknown) {
  localStorage.setItem(name, JSON.stringify(value));
}

export function removeJson(name: string) {
  localStorage.removeItem(name);
}
