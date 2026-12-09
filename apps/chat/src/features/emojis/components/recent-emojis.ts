// The emojis the person picked last, newest first. Kept per browser.
const KEY = "soroi-chat:recent-emojis";
const MAX = 24;

export function recentEmojis(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(value)
      ? value.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

export function rememberEmoji(emoji: string) {
  try {
    const next = [emoji, ...recentEmojis().filter((item) => item !== emoji)];
    localStorage.setItem(KEY, JSON.stringify(next.slice(0, MAX)));
  } catch {
    // Private mode or a full storage: the list just does not grow.
  }
}
