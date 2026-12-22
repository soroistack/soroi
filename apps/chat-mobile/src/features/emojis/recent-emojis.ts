import { readJson, writeJson } from "~/features/store/disk";

const MAX = 24;
const USUAL = ["👍", "❤️", "😂", "🎉", "👀", "✅"];

/** The emojis the person picked last, newest first. */
export function recentEmojis() {
  return readJson<string[]>("recent-emojis") ?? [];
}

export function rememberEmoji(emoji: string) {
  const others = recentEmojis().filter((item) => item !== emoji);
  writeJson("recent-emojis", [emoji, ...others].slice(0, MAX));
}

/** Six for one tap: the recent ones, filled up with the usual ones. */
export function quickEmojis() {
  return [...new Set([...recentEmojis(), ...USUAL])].slice(0, USUAL.length);
}
