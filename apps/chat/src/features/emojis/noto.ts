import animatedKeys from "~/features/emojis/noto-animated.json";

// Standard emojis show as Google Noto Emoji images (public/emoji/noto-17). The folder name
// carries the Noto version, so the files never change and are cached for a year.
const BASE = "/emoji/noto-17";
const ANIMATED = new Set<string>(animatedKeys);

/** The Noto file name of one emoji: code points in hex, 4 digits at least, without U+FE0F. */
export function notoKey(emoji: string) {
  return [...emoji]
    .map((char) => char.codePointAt(0)!)
    .filter((point) => point !== 0xfe0f)
    .map((point) => point.toString(16).padStart(4, "0"))
    .join("_");
}

export function notoUrl(emoji: string, animated = false) {
  const key = notoKey(emoji);
  return animated && ANIMATED.has(key)
    ? `${BASE}/a/${key}.webp`
    : `${BASE}/s/${key}.webp`;
}

export function notoAnimates(emoji: string) {
  return ANIMATED.has(notoKey(emoji));
}
