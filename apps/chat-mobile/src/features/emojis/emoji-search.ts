// Search over workspace and standard emojis, for the picker and the :name: list in the composer.

export type UnicodeEmoji = {
  char: string;
  label: string;
  // GitHub-style names like "thumbsup", space-separated.
  shortcodes: string;
  tags: string;
  group: number;
};

export type CustomEmoji = { id: string; name: string };

// A picked emoji: a character, or a workspace emoji as ":name:".
export type EmojiChoice =
  | { kind: "unicode"; emoji: string; label: string }
  | { kind: "custom"; emoji: string; label: string; id: string };

// emojibase groups. Group 2 (skin tone parts) is not in the data.
export const EMOJI_GROUPS: Record<number, string> = {
  0: "Smileys and emotion",
  1: "People and body",
  3: "Animals and nature",
  4: "Food and drink",
  5: "Travel and places",
  6: "Activities",
  7: "Objects",
  8: "Symbols",
  9: "Flags",
};

export function customChoice(item: CustomEmoji): EmojiChoice {
  return {
    kind: "custom",
    emoji: `:${item.name}:`,
    label: `:${item.name}:`,
    id: item.id,
  };
}

export function unicodeChoice(item: UnicodeEmoji): EmojiChoice {
  return { kind: "unicode", emoji: item.char, label: item.label };
}

/**
 * Best first: an exact name, then an exact search word, then a name that starts with the query,
 * then a word that does, then a name that contains it. Workspace emojis go first at each level.
 */
export function searchEmojis(
  query: string,
  custom: CustomEmoji[],
  unicode: UnicodeEmoji[],
  limit = 80,
): EmojiChoice[] {
  const wanted = query.trim().toLowerCase().replace(/^:|:$/g, "");
  if (!wanted) return [];
  const levels: EmojiChoice[][] = [[], [], [], [], []];
  const rank = (names: string[], words: string[]) => {
    if (names.includes(wanted)) return 0;
    if (words.includes(wanted)) return 1;
    if (names.some((name) => name.startsWith(wanted))) return 2;
    if (words.some((word) => word.startsWith(wanted))) return 3;
    if (names.some((name) => name.includes(wanted))) return 4;
    return -1;
  };
  for (const item of custom) {
    const level = rank([item.name], []);
    if (level >= 0) levels[level]!.push(customChoice(item));
  }
  for (const item of unicode) {
    const label = item.label.toLowerCase();
    const shortcodes = item.shortcodes ? item.shortcodes.split(" ") : [];
    const words = [...label.split(" "), ...item.tags.split(" ")];
    const level = rank([label, ...shortcodes], words);
    if (level >= 0) levels[level]!.push(unicodeChoice(item));
  }
  return levels.flat().slice(0, limit);
}
