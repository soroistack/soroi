import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import compact from "emojibase-data/en/compact.json" with { type: "json" };
import github from "emojibase-data/en/shortcodes/github.json" with { type: "json" };

// Writes the standard emojis for the picker and :name: search: [emoji, label, shortcodes, tags, group].
// Run it after an emojibase-data update: `pnpm emoji:data`. Skin tones are left out.
const out = compact
  .filter((item) => item.group !== undefined && item.group !== 2)
  .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  .map((item) => {
    const codes = github[item.hexcode as keyof typeof github] as
      | string
      | string[]
      | undefined;
    const shortcodes = Array.isArray(codes) ? codes : codes ? [codes] : [];
    return [
      item.unicode,
      item.label,
      shortcodes.join(" "),
      (item.tags ?? []).join(" "),
      item.group,
    ];
  });

await writeFile(
  resolve("src/features/emojis/unicode-emojis.json"),
  JSON.stringify(out),
);
console.info(`${out.length} emojis.`);
