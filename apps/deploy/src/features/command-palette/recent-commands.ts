import { z } from "zod";

const STORAGE_KEY = "orbit:recent-commands";
const MAX_RECENT = 5;

const recentSchema = z.array(z.string()).catch([]);

// Stub until the API records recently opened resources. Keeps command IDs in this browser only.
export function readRecentCommandIds() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? recentSchema.parse(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

export function rememberCommand(id: string) {
  const next = [id, ...readRecentCommandIds().filter((x) => x !== id)].slice(
    0,
    MAX_RECENT,
  );
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage can be full or blocked. Recent items are optional.
  }
}
