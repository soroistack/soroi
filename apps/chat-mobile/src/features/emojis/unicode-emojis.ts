import type { UnicodeEmoji } from "~/features/emojis/emoji-search";

let list: UnicodeEmoji[] | null = null;

/** The standard emojis, read on first use. */
export function unicodeEmojis() {
  list ??= (
    require("~/features/emojis/unicode-emojis.json") as [
      string,
      string,
      string,
      string,
      number,
    ][]
  ).map(([char, label, shortcodes, tags, group]) => ({
    char,
    label,
    shortcodes,
    tags,
    group,
  }));
  return list;
}
